import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { siteTitle } from '../content';
import { getAboutLinks } from '../data';
import { ThemeSwitch } from './theme';
import '../public/site.css';
import '../public/shelf-theme.css';
import './shelf.css';

export const metadata: Metadata = { title: { default: siteTitle, template: `%s · ${siteTitle}` } };

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection();
  const { navUrl } = await getAboutLinks();
  return <html lang="zh-CN" suppressHydrationWarning>
    <body className="shelf-theme">
      <a className="skip" href="#main">跳到主要内容</a>
      <header className="frame site-header">
        <Link className="brand" href="/">
          {/* Reuse the browser icon in the site header. */}
          <img src="/icon.svg" alt="" width={23} height={23} />{siteTitle}
        </Link>
        <nav aria-label="网站导航"><Link href="/works">作品</Link><Link href="/articles">文章</Link><a href={navUrl || '/#about'}>关于</a><ThemeSwitch /></nav>
      </header>
      <main className="frame" id="main">{children}</main>
      <footer className="frame footer"><span>Itetsu · 个人博客</span><Link href="/">回到首页</Link></footer>
    </body>
  </html>;
}
