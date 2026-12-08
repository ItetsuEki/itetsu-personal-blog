import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { dataDir, openStore } from './storage.mjs';
import { projectImagePath, renderMarkdown } from './markdown.mjs';

const sessionAge = 8 * 60 * 60 * 1000;
const types = { website: true, software: true, plugin: true };

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const imageTypes = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};
const imageLimit = 900 * 1024;

function requestBody(request, mime, limit, tooLarge) {
  // 写请求使用自定义请求头和约定的 MIME，阻止普通跨站表单直接提交。
  if (request.headers['x-blog-request'] !== '1' || request.headers['content-type']?.split(';')[0] !== mime) {
    throw new RequestError(415, '请求格式无效。');
  }
  return new Promise((accept, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      // 超限时停止积累数据，等请求体读完再返回明确的错误。
      if (size <= limit) chunks.push(chunk);
    });
    request.on('error', reject);
    request.on('end', () => {
      if (size > limit) return reject(new RequestError(413, tooLarge));
      accept(Buffer.concat(chunks));
    });
  });
}

async function jsonBody(request) {
  const data = await requestBody(request, 'application/json', 180_000, '内容过长。');
  try {
    const value = JSON.parse(data.toString());
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new RequestError(400, '请求内容无效。');
  }
}

function imageExtension(data) {
  // 文件后缀由上传内容的文件头决定。
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return '.jpg';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  throw new RequestError(400, '请选择有效的 PNG、JPEG 或 WebP 图片。');
}

function aboutUrl(value) {
  const message = '请输入完整的 HTTP(S) 网址或以 / 开头的站内路径。';
  if (typeof value !== 'string' || value.length > 2048) throw new RequestError(400, message);
  const url = value.trim();
  if (!url) return '';
  if (/[\\\u0000-\u001f\u007f]/.test(url)) throw new RequestError(400, message);
  // 允许站内根路径，双斜杠开头会被浏览器解释成外站地址。
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const parsed = new URL(url);
    if (/^https?:\/\//i.test(url) && !parsed.username && !parsed.password) return parsed.href;
  } catch { /* Return a readable validation error below. */ }
  throw new RequestError(400, message);
}

function entryFrom(input, id, article = false, previous = null) {
  function field(key, max, required = false) {
    const value = input[key] ?? '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
      throw new RequestError(400, '请填写必填项，并检查内容长度。');
    }
    return value.trim();
  }

  function link(key) {
    const value = field(key, 2048);
    if (!value) return '';
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
      if (key === 'github' && (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.pathname === '/')) throw new Error();
      return url.href;
    } catch {
      throw new RequestError(400, key === 'github' ? 'GitHub 链接需指向 https://github.com 下的页面。' : '请输入有效的 HTTP 或 HTTPS 链接。');
    }
  }

  const type = article ? 'article' : field('type', 20, true);
  const status = field('status', 20, true);
  if ((!article && !Object.hasOwn(types, type)) || !['draft', 'published'].includes(status)) {
    throw new RequestError(400, '请选择有效的类别和状态。');
  }
  const tags = [...new Set(field('tags', 300).split(/[,，]/).map(tag => tag.trim()).filter(Boolean))];
  if (tags.length > 12 || tags.some(tag => tag.length > 30)) throw new RequestError(400, '最多添加 12 个标签，每个标签最多 30 字。');
  const entry = {
    id, type, status, tags, title: field('title', 100, true), summary: field('summary', 240, true),
    body: field('body', 40_000, article),
  };
  const logo = article ? '' : Object.hasOwn(input, 'logo') ? field('logo', 80) : (previous?.logo || '');
  if (logo && !projectImagePath.test(logo)) throw new RequestError(400, '请通过后台上传项目 Logo。');
  // 文章第一次发布时记下日期，后续编辑或撤回继续沿用。
  return article
    ? { ...entry, publishedAt: previous?.publishedAt || (status === 'published' ? new Date().toISOString() : '') }
    : { ...entry, website: link('website'), github: link('github'), download: link('download'), logo };
}

export function createBlog({ store, password, secureCookie = false } = {}) {
  if (typeof password !== 'string' || password.length < 12) throw new Error('BLOG_ADMIN_PASSWORD 至少需要 12 个字符。');
  const passwordHash = createHash('sha256').update(password).digest();
  // 会话只保存在当前 API 进程，服务重启后需重新登录。
  const sessions = new Map();
  let failures = 0;
  let retryAt = 0;
  const imageDirectory = resolve(dataDir, 'images');
  const cookie = (value, age) => `blog_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secureCookie ? '; Secure' : ''}`;

  return createServer(async (request, response) => {
    const send = (status, mime, body, extra = {}) => {
      response.writeHead(status, {
        'Content-Type': mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' https:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        ...extra,
      });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const json = (status, body, headers) => send(status, 'application/json; charset=utf-8', JSON.stringify(body), headers);
    let path = '';

    try {
      const url = new URL(request.url, 'http://localhost');
      path = url.pathname;
      const method = request.method;
      const token = request.headers.cookie?.match(/(?:^|;\s*)blog_session=([a-f0-9]{64})(?:;|$)/)?.[1];
      const now = Date.now();
      const signedIn = Boolean(token && sessions.get(token) > now);

      if (path === '/api/login' && method === 'POST') {
        if (now < retryAt) throw new RequestError(429, '尝试次数过多，请一分钟后重试。');
        const body = await jsonBody(request);
        if (Date.now() < retryAt) throw new RequestError(429, '尝试次数过多，请一分钟后重试。');
        const candidate = typeof body.password === 'string' ? body.password : '';
        if (!timingSafeEqual(passwordHash, createHash('sha256').update(candidate).digest())) {
          if (++failures >= 6) {
            failures = 0;
            retryAt = Date.now() + 60_000;
          }
          throw new RequestError(401, '密码错误。');
        }
        failures = 0;
        for (const [key, expiry] of sessions) {
          if (expiry <= now || key === token) sessions.delete(key);
        }
        if (sessions.size >= 32) sessions.delete(sessions.keys().next().value);
        const fresh = randomBytes(32).toString('hex');
        sessions.set(fresh, now + sessionAge);
        return json(200, { ok: true }, { 'Set-Cookie': cookie(fresh, sessionAge / 1000) });
      }

      if (path === '/api/session' && method === 'GET') return json(200, { signedIn });
      if (path === '/api/public/about-links' && method === 'GET') return json(200, await store.getAboutLinks());
      const publicRoute = path.match(/^\/api\/public\/(projects|articles)(?:\/([a-f0-9-]{36}))?$/);
      if (publicRoute && method === 'GET') {
        const [, group, id] = publicRoute;
        const article = group === 'articles';
        if (!id) return json(200, await store.list(article, true));
        const entry = await store.get(id, article, true);
        if (entry) return json(200, entry);
        throw new RequestError(404, '内容不存在。');
      }
      // 公开读取路由已在上方处理，其余 API 都要求管理员会话。
      if (path.startsWith('/api/')) {
        if (!signedIn) throw new RequestError(401, '请重新登录。');
        if (path === '/api/logout' && method === 'POST') {
          await jsonBody(request);
          sessions.delete(token);
          return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
        }
        if (path === '/api/about-links' && method === 'PUT') {
          const input = await jsonBody(request);
          const portraitUrl = input.portraitUrl;
          if (portraitUrl !== undefined && portraitUrl !== '') {
            const filename = typeof portraitUrl === 'string' && projectImagePath.exec(portraitUrl)?.[1];
            if (!filename || !existsSync(resolve(imageDirectory, filename))) throw new RequestError(400, '请通过后台上传轮播图片。');
          }
          const ownerName = input.ownerName;
          if (ownerName !== undefined && (typeof ownerName !== 'string' || ownerName.length > 32 || /[\u0000-\u001f\u007f]/.test(ownerName))) {
            throw new RequestError(400, '昵称最多 32 个字符，请使用单行文字。');
          }
          const links = { navUrl: aboutUrl(input.navUrl), carouselUrl: aboutUrl(input.carouselUrl), portraitUrl, ownerName: ownerName?.trim() };
          await store.setAboutLinks(links);
          return json(200, await store.getAboutLinks());
        }
        if (path === '/api/markdown/preview' && method === 'POST') {
          const { body } = await jsonBody(request);
          if (typeof body !== 'string' || body.length > 40_000) throw new RequestError(400, 'Markdown 内容最多 40000 字符。');
          return json(200, { html: renderMarkdown(body) });
        }
        if (path === '/api/images' && method === 'POST') {
          const data = await requestBody(request, 'application/octet-stream', imageLimit, '图片不能超过 900 KB。');
          const extension = imageExtension(data);
          // 内容哈希同时用作文件名和去重键，同一图片只写入一次。
          const filename = createHash('sha256').update(data).digest('hex') + extension;
          mkdirSync(imageDirectory, { recursive: true, mode: 0o700 });
          try {
            writeFileSync(resolve(imageDirectory, filename), data, { mode: 0o600, flag: 'wx' });
          } catch (error) {
            if (error.code !== 'EEXIST') throw error;
          }
          return json(201, { url: `/media/${filename}` });
        }
        const collection = path.match(/^\/api\/(entries|articles)(?:\/([a-f0-9-]{36}))?$/);
        if (collection) {
          const [, group, id] = collection;
          const article = group === 'articles';
          if (!id && method === 'GET') return json(200, await store.list(article));
          if (!id && method === 'POST') {
            const entry = entryFrom(await jsonBody(request), randomUUID(), article);
            await store.add(entry);
            return json(201, entry);
          }
          if (id && ['PUT', 'DELETE'].includes(method)) {
            const body = await jsonBody(request);
            if (method === 'DELETE') {
              if (!await store.remove(id, article)) throw new RequestError(404, '条目不存在。');
              return json(200, { ok: true });
            }
            const current = await store.get(id, article);
            if (!current) throw new RequestError(404, '条目不存在。');
            const entry = entryFrom(body, id, article, current);
            if (!await store.update(entry, article)) throw new RequestError(404, '条目不存在。');
            return json(200, entry);
          }
        }
        throw new RequestError(404, '找不到接口。');
      }

      if (method !== 'GET' && method !== 'HEAD') throw new RequestError(405, '请求方法不受支持。');
      const media = path.match(projectImagePath);
      // 访客只能读取公开轮播或已发布内容实际引用的图片。
      const publishedImage = media && !signedIn && (await store.hasPublishedLogo(path) || (await store.getAboutLinks()).portraitUrl === path);
      const visibleImages = new Set();
      if (media && !signedIn && !publishedImage) {
        for (const body of await store.visibleBodies(media[1])) renderMarkdown(body, visibleImages);
      }
      if (media && (signedIn || publishedImage || visibleImages.has(media[1]))) {
        try {
          return send(200, imageTypes[extname(media[1])], readFileSync(resolve(imageDirectory, media[1])));
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
      if (path === '/healthz') {
        await store.list(false, true);
        return send(200, 'text/plain; charset=utf-8', 'ok\n');
      }
      throw new RequestError(404, '页面不存在，或内容尚未发布。');
    } catch (error) {
      const status = error instanceof RequestError ? error.status : 500;
      const message = status === 500 ? '服务暂时不可用，请稍后重试。' : error.message;
      if (status === 500) console.error(error);
      return json(status, { error: message });
    }
  });
}

const port = Number(process.env.PORT || 8001);
const password = process.env.BLOG_ADMIN_PASSWORD;
if (!password || password.length < 12) throw new Error('BLOG_ADMIN_PASSWORD 至少需要 12 个字符。');
const store = await openStore();
const server = createBlog({ store, password, secureCookie: process.env.BLOG_SECURE_COOKIE === '1' });
server.listen(port, process.env.BLOG_BIND_HOST || '127.0.0.1', () => console.log('博客 API 正在监听 ' + port));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close(() => { void store.close(); }));
