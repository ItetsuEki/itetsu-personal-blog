import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

// 以脚本位置定位前后端，子进程各自在自己的目录运行。
const apiDir = fileURLToPath(new URL('./api/', import.meta.url));
const webDir = fileURLToPath(new URL('./web/', import.meta.url));
const nextBin = fileURLToPath(new URL('./web/node_modules/next/dist/bin/next', import.meta.url));
const dependencies = ['api/node_modules/markdown-it/package.json', 'web/node_modules/next/package.json'];
const host = '127.0.0.1';
const apiPort = Number(process.env.LOCAL_API_PORT || 8001);
const webPort = Number(process.env.LOCAL_WEB_PORT || 3000);
const origin = `http://${host}:${apiPort}`;
const children = new Set();
let stopping = false;

async function password() {
  if (process.env.BLOG_ADMIN_PASSWORD) return process.env.BLOG_ADMIN_PASSWORD;
  if (!process.stdin.isTTY) throw new Error('请设置 BLOG_ADMIN_PASSWORD，或在 PowerShell 中交互启动。');
  // 屏蔽终端输入回显，密码只通过子进程环境变量传给 API。
  const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const input = createInterface({ input: process.stdin, output, terminal: true });
  input.on('SIGINT', () => { input.close(); process.exitCode = 130; });
  process.stdout.write('设置本地后台密码（至少 12 个字符，输入不显示）：');
  try { return await input.question(''); }
  finally { input.close(); process.stdout.write('\n'); }
}

function checkPort(port) {
  return new Promise((ok, fail) => {
    const probe = createServer();
    probe.once('error', error => fail(new Error(`本地端口 ${port} 无法使用（${error.code}）。`)));
    probe.listen(port, host, () => probe.close(ok));
  });
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (process.platform !== 'win32' || !child.pid) {
      child.kill();
      continue;
    }
    // Windows 下连同 Next.js 启动的子进程一起结束，释放本地端口。
    const cleanup = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    cleanup.once('error', () => child.kill());
  }
}

function run(args, cwd, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.once('error', error => { console.error(error.message); stop(1); });
  child.once('exit', code => { children.delete(child); if (!stopping) stop(code || 1); });
}

try {
  if (dependencies.some(relative => !existsSync(new URL(relative, import.meta.url)))) {
    throw new Error('首次运行请先执行 npm.cmd run setup。');
  }
  if ([apiPort, webPort].some(port => !Number.isInteger(port) || port < 1 || port > 65535) || apiPort === webPort) {
    throw new Error('前后端端口必须是不同的有效端口。');
  }
  await Promise.all([checkPort(apiPort), checkPort(webPort)]);
  const secret = await password();
  if (secret.length < 12) throw new Error('后台密码至少 12 个字符。');
  process.once('SIGINT', () => stop(0));
  process.once('SIGTERM', () => stop(0));
  run(['server.mjs'], apiDir, {
    ...process.env, PORT: String(apiPort), BLOG_BIND_HOST: host, BLOG_ADMIN_PASSWORD: secret, BLOG_SECURE_COOKIE: '0',
  });
  // 等 API 和数据库就绪再启动前端，避免首屏先收到连接错误。
  let ready = false;
  for (let attempt = 0; attempt < 60 && !stopping; attempt++) {
    const response = await fetch(origin + '/healthz', { signal: AbortSignal.timeout(800) }).catch(() => null);
    if (response?.ok) { await response.text(); ready = true; break; }
    await sleep(200);
  }
  if (!stopping && !ready) throw new Error('后端未通过健康检查。');
  if (!stopping) run([nextBin, 'dev', '--hostname', host, '--port', String(webPort)], webDir, {
    ...process.env, BLOG_API_URL: origin,
  });
} catch (error) {
  if (process.exitCode !== 130) { console.error(error.message); stop(1); }
}
