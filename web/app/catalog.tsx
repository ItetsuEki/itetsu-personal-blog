import Link from 'next/link';
import { kinds, type Group } from '../content';
import { list } from '../data';
import { Cards, FeaturedCard } from './cards';

export async function Catalog({ group, filters }: { group: Group; filters: { type?: string; tag?: string } }) {
  const articles = group === 'articles';
  const base = articles ? '/articles' : '/works';
  const entries = await list(group);
  const tags = [...new Set(entries.flatMap(entry => entry.tags))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const type = typeof filters.type === 'string' && ['website', 'software', 'plugin'].includes(filters.type) && !articles ? filters.type : '';
  const tag = typeof filters.tag === 'string' ? filters.tag : '';
  const filtered = entries.filter(entry => (!type || entry.type === type) && (!tag || entry.tags.includes(tag)));
  // 筛选条件编码到 URL，切换一项时保留另一项，链接也可以直接分享。
  const href = (kind: string, label: string) => {
    const query = new URLSearchParams();
    if (kind) query.set('type', kind);
    if (label) query.set('tag', label);
    return base + (query.size ? '?' + query : '');
  };
  const [lead, ...rest] = filtered;
  return <section className={articles ? 'journal' : 'journal project-catalog'}>
    {articles ? <header className="journal-masthead"><h1>开发<em>手记</em></h1></header>
      : <header className="journal-masthead project-masthead"><h1>作品<em>目录</em></h1><p className="muted">{filtered.length} 个{type || tag ? '符合筛选的' : '已发布'}作品</p></header>}
    {!articles && <nav className="journal-tags" aria-label="项目分类">
      <Link className="button pill" aria-current={!type ? 'page' : undefined} href={href('', tag)}>全部类别</Link>
      {(['website', 'software', 'plugin'] as const).map(value => <Link key={value} className="button pill" href={href(value, tag)} aria-current={type === value ? 'page' : undefined}>{kinds[value]}</Link>)}
    </nav>}
    {(tags.length > 0 || tag) && <nav className="journal-tags" aria-label="标签">
      <Link className="button pill" href={href(type, '')} aria-current={!tag ? 'page' : undefined}>全部标签</Link>
      {tags.map(value => <Link key={value} className="button pill" href={href(type, value)} aria-current={tag === value ? 'page' : undefined}>{value}</Link>)}
    </nav>}
    {lead ? <>
      <FeaturedCard entry={lead} articleLabel={tag ? '筛选结果' : '最新文章'} />
      {rest.length > 0 && <Cards entries={rest} projectCatalog={!articles} />}
    </> : <Cards entries={filtered} />}
  </section>;
}
