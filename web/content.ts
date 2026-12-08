export const defaultOwnerName = 'Itetsu';
export const shelfTitle = (ownerName: string) => `${ownerName.toUpperCase()}'S SOFTWARE SHELF`;
export type AboutLinks = { navUrl: string; carouselUrl: string; portraitUrl: string; ownerName: string };

export type Entry = {
  id: string; type: 'website' | 'software' | 'plugin' | 'article'; status: 'draft' | 'published';
  title: string; summary: string; tags: string[]; body: string;
  website: string; github: string; download: string; publishedAt: string;
  logo?: string;
};
export type Group = 'projects' | 'articles';
export const kinds = { website: '项目网站', software: '应用软件', plugin: '插件', article: '文章' };
export const pathFor = (entry: Pick<Entry, 'type' | 'id'>) => (entry.type === 'article' ? '/article/' : '/entry/') + entry.id;
