import Link from 'next/link';
import { defaultOwnerName, shelfTitle, type Entry } from '../content';
import { getAboutLinks, list } from '../data';
import { Cards, FeaturedCard } from './cards';
import Carousel from './carousel';

function HomeSection({ title, href, entries }: { title: string; href: string; entries: Entry[] }) {
  // 奇数时先提一项做横卡，余下卡片正好填满双列布局。
  const [featured, ...rest] = entries.length % 2 ? entries : [];
  return <section className="section">
    <div className="section-heading"><h2>{title}</h2><Link href={href}>查看全部 →</Link></div>
    {featured && <FeaturedCard entry={featured} />}
    {featured ? rest.length > 0 && <Cards entries={rest} /> : <Cards entries={entries} />}
  </section>;
}

export default async function Home() {
  const [projects, articles, about] = await Promise.all([list('projects'), list('articles'), getAboutLinks()]);
  const ownerName = about.ownerName || defaultOwnerName;
  return <>
    <section className="launch-stage" id="about" aria-labelledby="hero-title">
      <div className="launch-copy"><p className="prompt">个人作品集</p>
        <h1 id="hero-title">你好，我是 <em>{ownerName}.</em></h1>
        <p className="launch-focus">AI应用和独立工具制作者</p>
        <div className="actions launch-actions"><Link className="button primary" href="/works">浏览作品</Link><Link className="button" href="/articles">阅读文章</Link></div>
      </div>
      <Carousel project={projects[0]} article={articles[0]} aboutUrl={about.carouselUrl || '/#about'} portraitUrl={about.portraitUrl} siteTitle={shelfTitle(ownerName)} />
    </section>
    <HomeSection title="作品目录" href="/works" entries={projects} />
    <HomeSection title="文章" href="/articles" entries={articles} />
  </>;
}
