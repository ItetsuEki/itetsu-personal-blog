import Link from 'next/link';
import { kinds, pathFor, type Entry } from '../content';

export function Tags({ entry }: { entry: Entry }) {
  const page = entry.type === 'article' ? '/articles' : '/works';
  return entry.tags.length > 0 && <ul className="tags">{entry.tags.map(tag =>
    <li key={tag}><Link href={`${page}?tag=${encodeURIComponent(tag)}`}>{tag}</Link></li>)}</ul>;
}

export function Links({ entry }: { entry: Entry }) {
  const links = [[entry.website, entry.type === 'plugin' ? '插件页面' : '访问项目网站'],
    [entry.download, '前往下载页'], [entry.github, 'GitHub 源码']];
  return <>{links.map(([href, label]) => /^https?:\/\//i.test(href) &&
    <a className="button" key={label} href={href} rel="noreferrer">{label}</a>)}</>;
}

export function EntryDate({ entry }: { entry: Entry }) {
  const date = new Date(entry.publishedAt);
  return !isNaN(date.valueOf()) && <time dateTime={date.toISOString()}>
    {new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(date)}
  </time>;
}

export function ProjectArt({ type, logo }: Pick<Entry, 'type' | 'logo'>) {
  return <div className={`project-art shelf-slide-${type}`} aria-hidden="true">
    {logo ? <img className="project-logo" src={logo} alt="" /> : <div className="shelf-art"><i /><i /><i /></div>}
  </div>;
}

export function FeaturedCard({ entry, articleLabel }: { entry: Entry; articleLabel?: string }) {
  const article = entry.type === 'article';
  return <article className={article ? 'journal-feature' : 'journal-feature project-feature'}>
    {article ? <div className="journal-date">{articleLabel && <p className="prompt">{articleLabel}</p>}<EntryDate entry={entry} /></div>
      : <ProjectArt type={entry.type} logo={entry.logo} />}
    <div className="journal-story">
      {!article && <span className="prompt project-kind">{kinds[entry.type]}</span>}
      <h2><Link href={pathFor(entry)}>{entry.title}</Link></h2><p className="muted">{entry.summary}</p>
      <Tags entry={entry} />
      {article ? <Link className="journal-read" href={pathFor(entry)}>阅读文章 ↗</Link> : <div className="actions project-actions"><Link className="journal-read" href={pathFor(entry)}>项目说明 <span aria-hidden="true">↗</span></Link><Links entry={entry} /></div>}
    </div>
  </article>;
}

export function Cards({ entries, projectCatalog = false }: { entries: Entry[]; projectCatalog?: boolean }) {
  if (!entries.length) return <p className="empty">暂无内容。</p>;
  return <div className={projectCatalog ? 'entries project-entries' : 'entries'}>{entries.map(entry => <article className="entry-card" key={entry.id}>
    {projectCatalog && <ProjectArt type={entry.type} logo={entry.logo} />}
    <div className="entry-body">
      <p className="prompt">{entry.type === 'article' ? <EntryDate entry={entry} /> : kinds[entry.type]}</p>
      <h3><Link href={pathFor(entry)}>{entry.title}</Link></h3>
      <p className="muted">{entry.summary}</p><Tags entry={entry} />
      <div className="actions"><Link className="button pill" href={pathFor(entry)}>{entry.type === 'article' ? '阅读文章' : '项目说明'}</Link><Links entry={entry} /></div>
    </div>
  </article>)}</div>;
}
