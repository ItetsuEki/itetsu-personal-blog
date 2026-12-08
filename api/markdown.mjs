import MarkdownIt from 'markdown-it';

export const projectImagePath = /^\/media\/([a-f0-9]{64}\.(?:png|jpg|webp))$/;
// 与 web/markdown.mjs 使用相同的渲染规则，保证后台预览和公开详情一致。
const markdown = new MarkdownIt({ html: false, breaks: true });
const image = markdown.renderer.rules.image;
// 兼容旧编辑器把一整段图片语法误插进现有图片地址的内容。
const nestedUpload = /^!%5B[^()]*?%5D\((\/media\/[^()]+)\)$/;

markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const original = token.attrGet('src');
  const src = nestedUpload.exec(original)?.[1] ?? original;
  const local = projectImagePath.exec(src);
  if (local) {
    token.attrSet('src', src);
    // 访问媒体时，API 用这个集合确认正文实际引用了哪些图片。
    env.images?.add(local[1]);
  } else {
    let url;
    try { url = new URL(src); } catch { /* README 的仓库相对路径无法独立加载。 */ }
    if (url?.protocol !== 'https:' || url.username || url.password) {
      const alt = renderer.renderInlineAsText(token.children, options, env);
      return markdown.utils.escapeHtml(alt);
    }
  }
  const next = tokens[index + 1];
  // 编辑器把对齐和宽度写在图片后，渲染时转为属性并消耗这段标记。
  const settings = next?.type === 'text' && /^\{align=(left|center|right)(?: width=([1-9]\d{0,3}))?\}/.exec(next.content);
  if (settings && (!settings[2] || Number(settings[2]) <= 2400)) {
    token.attrSet('class', `markdown-image-${settings[1]}`);
    if (settings[2]) token.attrSet('width', settings[2]);
    next.content = next.content.slice(settings[0].length);
  }
  token.attrSet('loading', 'lazy');
  token.attrSet('decoding', 'async');
  return image(tokens, index, options, env, renderer);
};

export function renderMarkdown(body, images) {
  return markdown.render(body, { images });
}
