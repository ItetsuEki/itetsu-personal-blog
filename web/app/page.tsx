import Link from 'next/link';
import { getAboutLinks, list } from '../data';
import { Cards } from './cards';
import Carousel from './carousel';

export default async function Home() {
  const [projects, articles, about] = await Promise.all([list('projects'), list('articles'), getAboutLinks()]);
  return <>
    <section className="launch-stage" id="about" aria-labelledby="hero-title">
      <div className="launch-copy"><p className="prompt">个人作品集</p>
        <h1 id="hero-title">你好，我是 <em>Itetsu.</em></h1>
        <p className="launch-focus">AI应用和独立工具制作者</p>
        <div className="actions launch-actions"><Link className="button primary" href="/works">浏览作品</Link><Link className="button" href="/articles">阅读文章</Link></div>
      </div>
      <Carousel project={projects[0]} article={articles[0]} aboutUrl={about.carouselUrl || '/#about'} portraitUrl={about.portraitUrl} />
    </section>
    <section className="section"><div className="section-heading"><h2>作品目录</h2><Link href="/works">查看全部 →</Link></div><Cards entries={projects.slice(0, 3)} /></section>
    <section className="section"><div className="section-heading"><h2>最新文章</h2><Link href="/articles">全部文章 →</Link></div><Cards entries={articles.slice(0, 3)} /></section>
  </>;
}
