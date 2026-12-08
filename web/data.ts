import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { AboutLinks, Entry, Group } from './content';

const origin = process.env.BLOG_API_URL || 'http://127.0.0.1:8001';

async function read<T>(path: string): Promise<T> {
  // 每次请求读取发布后的当前内容，后台保存后无需重新构建页面。
  const response = await fetch(origin + path, { cache: 'no-store' });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('内容服务暂时不可用');
  return response.json() as Promise<T>;
}
// 同一次服务端渲染中，页面、布局和标题共享站点设置请求。
export const getAboutLinks = cache(async (): Promise<AboutLinks> => {
  try { return await read<AboutLinks>('/api/public/about-links'); }
  catch { return { navUrl: '', carouselUrl: '', portraitUrl: '', ownerName: '' }; }
});
export const list = (group: Group) => read<Entry[]>('/api/public/' + group);
export const detail = (group: Group, id: string) => {
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  return read<Entry>(`/api/public/${group}/${id}`);
};
