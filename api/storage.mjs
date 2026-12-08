import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const dataDir = resolve(process.env.BLOG_DATA_DIR || fileURLToPath(new URL('../data/', import.meta.url)));
// Compose 配置了 PostgreSQL；Windows 直接启动时使用数据目录里的 SQLite。
const databaseUrl = process.env.DATABASE_URL;
const usePostgres = Boolean(databaseUrl || process.env.PGHOST);
const sqliteFile = resolve(dataDir, 'blog.sqlite3');
mkdirSync(dirname(sqliteFile), { recursive: true });

async function connection() {
  if (usePostgres) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: databaseUrl });
    return { query: async (sql, args = []) => (await pool.query(sql, args)).rows, close: () => pool.end() };
  }
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(sqliteFile);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  // 共用 SQL 中的参数按出现顺序编号，SQLite 将编号占位符改为位置占位符。
  return { query: async (sql, args = []) => db.prepare(sql.replace(/\$\d+/g, '?')).all(...args), close: () => db.close() };
}

export async function openStore() {
  const { query, close } = await connection();
  // ID、类别、状态和排序字段用于查询；可编辑字段整体保存在 content 中。
  await query(`CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft','published')),
    position TEXT NOT NULL,
    published_at TEXT NOT NULL,
    content ${usePostgres ? 'JSONB' : 'TEXT'} NOT NULL
  )`);
  await query('CREATE INDEX IF NOT EXISTS entries_catalog ON entries (status, kind, position DESC)');
  await query(`CREATE TABLE IF NOT EXISTS about_links (
    id INTEGER PRIMARY KEY CHECK (id = 1), nav_url TEXT NOT NULL, carousel_url TEXT NOT NULL
  )`);
  // 补齐旧数据库缺少的设置列，已有链接与轮播图直接沿用。
  for (const name of ['portrait_url', 'owner_name']) {
    if (usePostgres) {
      await query(`ALTER TABLE about_links ADD COLUMN IF NOT EXISTS ${name} TEXT NOT NULL DEFAULT ''`);
    } else {
      const hasColumn = async () => (await query('PRAGMA table_info(about_links)')).some(column => column.name === name);
      if (await hasColumn()) continue;
      try {
        await query(`ALTER TABLE about_links ADD COLUMN ${name} TEXT NOT NULL DEFAULT ''`);
      } catch (error) {
        // 并发启动时，另一进程可能已经添加了同一列。
        if (!(await hasColumn())) throw error;
      }
    }
  }
  const parse = row => typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
  const filter = article => article ? "kind = 'article'" : "kind IN ('website','software','plugin')";
  const condition = (article, published) => filter(article) + (published ? " AND status = 'published'" : '');
  const values = (entry, position) => [entry.id, entry.type, entry.status, position, entry.publishedAt || '', JSON.stringify(entry)];
  return {
    close,
    async getAboutLinks() {
      const [row] = await query('SELECT nav_url, carousel_url, portrait_url, owner_name FROM about_links WHERE id = 1');
      return { navUrl: row?.nav_url ?? '', carouselUrl: row?.carousel_url ?? '', portraitUrl: row?.portrait_url ?? '', ownerName: row?.owner_name ?? '' };
    },
    async setAboutLinks({ navUrl, carouselUrl, portraitUrl = null, ownerName = null }) {
      // 旧客户端省略的新字段沿用已保存值，显式传空串才清除。
      await query(`INSERT INTO about_links (id, nav_url, carousel_url, portrait_url, owner_name)
        VALUES (1, $1, $2, COALESCE($3, ''), COALESCE($4, ''))
        ON CONFLICT(id) DO UPDATE SET nav_url=excluded.nav_url, carousel_url=excluded.carousel_url,
          portrait_url=COALESCE($5, about_links.portrait_url), owner_name=COALESCE($6, about_links.owner_name)`,
      [navUrl, carouselUrl, portraitUrl, ownerName, portraitUrl, ownerName]);
    },
    async list(article, published = false) {
      const order = article ? 'published_at DESC, position DESC' : 'position DESC';
      return (await query(`SELECT content FROM entries WHERE ${condition(article, published)} ORDER BY ${order}, id`)).map(parse);
    },
    async get(id, article, published = false) {
      const [row] = await query(`SELECT content FROM entries WHERE id = $1 AND ${condition(article, published)}`, [id]);
      return row ? parse(row) : null;
    },
    async add(entry, position = new Date().toISOString()) {
      const rows = await query(`INSERT INTO entries (id,kind,status,position,published_at,content)
        VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO NOTHING RETURNING id`, values(entry, position));
      return rows.length === 1;
    },
    async update(entry, article) {
      const result = await query(`UPDATE entries SET kind=$1,status=$2,published_at=$3,content=$4
        WHERE id=$5 AND ${filter(article)} RETURNING id`,
      [entry.type, entry.status, entry.publishedAt || '', JSON.stringify(entry), entry.id]);
      return result.length === 1;
    },
    async remove(id, article) {
      const result = await query(`DELETE FROM entries WHERE id=$1 AND ${filter(article)} RETURNING id`, [id]);
      return result.length === 1;
    },
    async visibleBodies(name) {
      const content = usePostgres ? "content->>'body'" : "json_extract(content, '$.body')";
      return (await query(`SELECT ${content} AS body FROM entries WHERE status='published' AND ${content} LIKE $1`, ['%' + name + '%'])).map(row => row.body);
    },
    async hasPublishedLogo(path) {
      const logo = usePostgres ? "content->>'logo'" : "json_extract(content, '$.logo')";
      const rows = await query(`SELECT id FROM entries WHERE ${condition(false, true)} AND ${logo} = $1 LIMIT 1`, [path]);
      return rows.length > 0;
    },
  };
}
