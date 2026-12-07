'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="detail"><h1>内容暂时无法加载</h1><p>请确认 Node.js 后端已启动。</p>
    <div className="actions"><button type="button" onClick={reset}>重试</button></div>
  </section>;
}
