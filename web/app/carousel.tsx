'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { pathFor, type Entry } from '../content';

export default function Carousel({ project, article, aboutUrl, portraitUrl, siteTitle }: { project?: Entry; article?: Entry; aboutUrl: string; portraitUrl: string; siteTitle: string }) {
  const entries = [project, article].filter((item): item is Entry => Boolean(item));
  const length = entries.length + 1;
  const [index, setIndex] = useState(0);
  const [opening, setOpening] = useState(false);
  const [paused, pause] = useState(false);
  const [revision, restart] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const move = (step: number) => { pause(false); setIndex(value => (value + step + length) % length); restart(value => value + 1); };

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const key = 'shelf-next-opened';
    let enabled = true;
    let timeout: ReturnType<typeof setTimeout>;
    void (async () => {
      try {
        if (localStorage.getItem(key)) {
          // 曾经进入过首页且当前背景图已缓存时，跳过开场读条。
          const theme = document.documentElement.dataset.theme === 'day' ? 'day' : 'night';
          const request = new Request(location.origin + '/landscape-' + theme + '.jpg', { mode: 'same-origin', cache: 'only-if-cached' });
          if (request.cache !== 'only-if-cached') return;
          const response = await fetch(request);
          if (response.status !== 504) return;
        }
      } catch { /* A cold cache may reject instead of returning 504. */ }
      if (!enabled) return;
      setOpening(true);
      timeout = setTimeout(() => {
        try { localStorage.setItem(key, '1'); } catch { /* Storage is optional. */ }
        setOpening(false);
      }, 2400);
    })();
    return () => { enabled = false; clearTimeout(timeout); };
  }, []);
  useEffect(() => {
    // 用户主动切换时重计时；焦点停在卡片链接上时保留当前卡片。
    if (length < 2 || opening || paused) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const timer = setInterval(() => {
      if (!document.hidden && !motion.matches) setIndex(value => (value + 1) % length);
    }, 6500);
    return () => clearInterval(timer);
  }, [length, opening, paused, revision]);

  const entry = entries[index - 1];
  return <section className="shelf-carousel" aria-label="首页精选" onKeyDown={event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault(); move(event.key === 'ArrowLeft' ? -1 : 1);
  }}>
    {opening && <div className="opening" aria-hidden="true"><img src="/icon.svg" alt="" width={56} height={56} /><strong>{siteTitle}</strong><i /></div>}
    <div className="shelf-track" tabIndex={0} onTouchStart={event => {
      const point = event.touches[0]; touch.current = point ? { x: point.clientX, y: point.clientY } : null;
    }} onTouchEnd={event => {
      const start = touch.current; touch.current = null;
      const point = event.changedTouches[0];
      if (!start || !point) return;
      const dx = point.clientX - start.x;
      // 优先保留竖向滚动手势，只响应明显的横向滑动。
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(point.clientY - start.y) * 1.4) move(dx < 0 ? 1 : -1);
    }}>
      {entry ? <article key={entry.id} className={`shelf-slide shelf-slide-${entry.type} shelf-slide-content is-current slide-enter`}>
        <div className="shelf-art" aria-hidden>
          {entry.type !== 'article' && entry.logo ? <img className="shelf-slide-logo" src={entry.logo} alt="" /> : <><i /><i /><i /></>}
        </div>
        <div className="shelf-slide-copy">
          <p className="prompt">{entry.type === 'article' ? '最新文章' : '最新项目'}</p>
          <h2><Link href={pathFor(entry)} title={entry.title} onFocus={() => pause(true)} onBlur={() => pause(false)}>{entry.title}</Link></h2>
          <p className="muted shelf-slide-summary">{entry.summary}</p>
        </div>
      </article> : <a key="portrait" href={aboutUrl} className="shelf-slide shelf-slide-portrait is-current slide-enter" onFocus={() => pause(true)} onBlur={() => pause(false)}>
        {portraitUrl && <img src={portraitUrl} alt="" fetchPriority="high" />}
        <div className="shelf-portrait-copy"><h2>关于我 <span aria-hidden="true">↗</span></h2></div>
      </a>}
    </div>
    {length > 1 && <div className="shelf-select" role="group" aria-label="切换精选">
      {['关于作者', ...entries.map(item => item.type === 'article' ? '最新文章' : '最新项目')].map((label, i) =>
        <button key={label} type="button" aria-pressed={i === index} onClick={() => { setIndex(i); restart(value => value + 1); }}>{label}</button>)}
    </div>}
  </section>;
}
