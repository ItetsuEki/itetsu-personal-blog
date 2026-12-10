import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { defaultOwnerName, shelfTitle } from '../content';
import { getAboutLinks } from '../data';
import { ThemeSwitch } from './theme';
import '../public/site.css';
import '../public/shelf-theme.css';
import './shelf.css';

export async function generateMetadata(): Promise<Metadata> {
  // 等真实页面请求再读取昵称，生产构建不依赖已运行的 API。
  await connection();
  const { ownerName } = await getAboutLinks();
  const title = shelfTitle(ownerName || defaultOwnerName);
  return { title: { default: title, template: `%s · ${title}` } };
}

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const { navUrl, ownerName } = await getAboutLinks();
  const name = ownerName || defaultOwnerName;
  // 备案号由部署环境提供，源码和镜像可以复用。
  const icpFiling = process.env.BLOG_ICP_FILING?.trim();
  return <html lang="zh-CN" suppressHydrationWarning>
    <body className="shelf-theme">
      <a className="skip" href="#main">跳到主要内容</a>
      <header className="frame site-header">
        <Link className="brand" href="/">
          {/* 页头和浏览器标签页共用站点图标。 */}
          <img src="/icon.svg" alt="" width={23} height={23} />{shelfTitle(name)}
        </Link>
        <nav aria-label="网站导航"><Link href="/works">作品</Link><Link href="/articles">文章</Link><a href={navUrl || '/#about'}>关于</a><ThemeSwitch /></nav>
      </header>
      <main className="frame" id="main">{children}</main>
      <footer className="frame footer">
        <div className="footer-site">
          <span>{name} · 个人博客</span>
          {icpFiling && <a className="footer-filing" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">{icpFiling}</a>}
        </div>
        <Link href="/">回到首页</Link>
      </footer>
    </body>
  </html>;
}
