import { copyFileSync, constants, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { dataDir, openStore } from './storage.mjs';

if (!process.argv[2]) throw new Error('请指定旧博客的 data 目录');
const source = resolve(process.argv[2]);
const inputs = ['content.json', 'articles.json'].filter(name => existsSync(resolve(source, name)));
if (!inputs.length) throw new Error('指定目录没有旧站的内容文件');
const records = inputs.flatMap(name => {
  const rows = JSON.parse(readFileSync(resolve(source, name), 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(rows)) throw new Error(name + ' 不是内容数组');
  return rows.flatMap((entry, index) => {
    const allowed = name === 'articles.json' ? entry.type === 'article' : ['website', 'software', 'plugin'].includes(entry.type);
    if (!allowed) return [];
    if (!/^[a-f0-9-]{36}$/i.test(entry.id) || !['draft', 'published'].includes(entry.status)) throw new Error(name + ' 存在无效记录');
    return [{ entry: { summary: '', body: '', website: '', github: '', download: '', ...entry, tags: Array.isArray(entry.tags) ? entry.tags : [] },
      position: new Date(Date.UTC(2000, 0, 1) - index * 1000).toISOString() }];
  });
});
const sourceImages = resolve(source, 'images');
const target = resolve(dataDir, 'images');
mkdirSync(target, { recursive: true });
if (existsSync(sourceImages)) {
  for (const file of readdirSync(sourceImages, { withFileTypes: true })) {
    if (!file.isFile() || !/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(file.name)) continue;
    try { copyFileSync(resolve(sourceImages, file.name), resolve(target, file.name), constants.COPYFILE_EXCL); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
}
const store = await openStore();
try {
  let added = 0;
  for (const { entry, position } of records) if (await store.add(entry, position)) added++;
  console.log(`已导入 ${added} 条，跳过 ${records.length - added} 条已有记录。`);
} finally {
  await store.close();
}
