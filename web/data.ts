import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { AboutLinks, Entry, Group } from './content';

const origin = process.env.BLOG_API_URL || 'http://127.0.0.1:8001';

async function read<T>(path: string): Promise<T> {
  const response = await fetch(origin + path, { cache: 'no-store' });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('内容服务暂时不可用');
  return response.json() as Promise<T>;
}
export const getAboutLinks = cache(async () => {
  try { return await read<AboutLinks>('/api/public/about-links'); }
  catch { return { navUrl: '', carouselUrl: '', portraitUrl: '' }; }
});
export const list = (group: Group) => read<Entry[]>('/api/public/' + group);
export const detail = (group: Group, id: string) => {
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  return read<Entry>(`/api/public/${group}/${id}`);
};
