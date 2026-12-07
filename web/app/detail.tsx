import Link from 'next/link';
import { kinds, type Group } from '../content';
import { detail } from '../data';
import { renderMarkdown } from '../markdown.mjs';
import { EntryDate, Links, Tags } from './cards';

export async function Detail({ group, id }: { group: Group; id: string }) {
  const entry = await detail(group, id);
  const article = group === 'articles';
  return <article className="detail article-detail">
    <header className={article ? 'article-heading' : 'page-banner'}>
      <Link className="back" href={article ? '/articles' : '/works'}>← 返回{article ? '文章列表' : '作品目录'}</Link>
      <p className="prompt">{article ? <EntryDate entry={entry} /> : kinds[entry.type]}</p>
      <h1>{entry.title}</h1><p className="intro">{entry.summary}</p><Tags entry={entry} />
      {!article && <div className="actions"><Links entry={entry} /></div>}
    </header>
    {entry.body && <div className="detail-copy markdown" dangerouslySetInnerHTML={{ __html: renderMarkdown(entry.body) }} />}
  </article>;
}
