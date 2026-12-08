'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { defaultOwnerName, kinds, pathFor, type AboutLinks, type Entry, type Group } from '../../../content';

// 编辑时标签是可直接输入的字符串，保存后 API 返回去重后的数组。
type Form = Omit<Entry, 'tags'> & { tags: string };
function blank(group: Group): Form {
  return { id: '', type: group === 'articles' ? 'article' : 'website', status: 'draft',
    title: '', summary: '', tags: '', body: '', website: '', github: '', download: '', publishedAt: '' };
}
async function api<T>(path: string, method = 'GET', data?: object | File): Promise<T> {
  const file = data instanceof File;
  const response = await fetch(path, {
    method,
    headers: method === 'GET' ? undefined : { 'X-Blog-Request': '1', 'Content-Type': file ? 'application/octet-stream' : 'application/json' },
    body: method === 'GET' ? undefined : file ? data : JSON.stringify(data || {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? '操作失败');
  return result;
}

async function uploadImage(file: File) {
  if (file.size > 900 * 1024) throw new Error('图片不能超过 900 KB。');
  return (await api<{ url: string }>('/api/images', 'POST', file)).url;
}

export default function Admin({ group, aboutSettings }: { group?: Group; aboutSettings: boolean }) {
  const router = useRouter();
  const endpoint = group === 'articles' ? '/api/articles' : '/api/entries';
  const area = group === 'articles' ? '文章' : '项目';
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [about, setAbout] = useState<AboutLinks | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [preview, setPreview] = useState<{ html: string } | { error: string } | null>(null);
  const [notice, setNotice] = useState({ title: '', body: '' });
  const [remove, setRemove] = useState<Entry | null>(null);
  const [width, setWidth] = useState('');
  const [align, setAlign] = useState('left');
  const textarea = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const logoFile = useRef<HTMLInputElement>(null);
  const portraitFile = useRef<HTMLInputElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const success = useRef<HTMLDialogElement>(null);
  const field = (key: keyof Form, value: string) => {
    setForm(current => current ? { ...current, [key]: value } : current);
  };
  const body = form?.body;
  useEffect(() => {
    if (!previewOpen || body === undefined) return;
    // 连续输入时合并预览请求，旧请求晚返回也不会覆盖新正文。
    let active = true;
    const timer = setTimeout(() => {
      void api<{ html: string }>('/api/markdown/preview', 'POST', { body }).then(result => {
        if (active) setPreview(result);
      }).catch((cause: Error) => { if (active) setPreview({ error: cause.message }); });
    }, 160);
    return () => { active = false; clearTimeout(timer); };
  }, [body, previewOpen]);
  useEffect(() => {
    let active = true;
    void api<{ signedIn: boolean }>('/api/session').then(session => {
      if (active) setSignedIn(session.signedIn);
    }).catch(() => { if (active) { setSignedIn(false); setError('无法连接内容服务'); } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!group || !signedIn) return;
    let active = true;
    void api<Entry[]>(endpoint).then(rows => { if (active) setEntries(rows); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [endpoint, group, signedIn]);
  useEffect(() => {
    if (!aboutSettings || !signedIn) return;
    let active = true;
    void api<AboutLinks>('/api/public/about-links').then(links => { if (active) setAbout(links); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [aboutSettings, signedIn]);

  async function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    try { await task(); } catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败'); }
    finally { setBusy(false); }
  }
  function edit(entry?: Entry) {
    if (!group) return;
    setForm(entry ? { ...entry, tags: entry.tags.join('，') } : blank(group));
    setPreviewOpen(false); setPreview(null); setError(''); setWidth(''); setAlign('left');
  }
  function show(title: string, body: string) { setNotice({ title, body }); success.current?.showModal(); }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || busy) return;
    // 草稿和发布共用一个表单，提交按钮决定要保存的状态。
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status = submitter?.value === 'published' ? 'published' : 'draft';
    void run(async () => {
      const saved = await api<Entry>(endpoint + (form.id ? '/' + form.id : ''), form.id ? 'PUT' : 'POST', { ...form, status });
      setEntries(rows => form.id ? rows.map(row => row.id === saved.id ? saved : row) : [saved, ...rows]);
      setForm(null); setPreviewOpen(false); setPreview(null);
      show('保存成功', status === 'draft' ? '已保存为草稿。' : area + '已发布。');
    });
  }
  function updateImage(url?: string) {
    if (!form || !textarea.current) return;
    const size = width.trim();
    if (size && (!/^[1-9][0-9]{0,3}$/.test(size) || Number(size) > 2400)) throw new Error('宽度请输入 1–2400 px，或留空。');
    const note = `{align=${align}${size ? ' width=' + size : ''}}`;
    const start = textarea.current.selectionStart, end = textarea.current.selectionEnd;
    // 光标在已有图片语法内时替换对应图片或排版；否则在光标处插入。
    const references = /!\[((?:\\.|[^\]\\\r\n])*)\]\((?:\\.|[^()\\\r\n]|\((?:\\.|[^()\\\r\n]|\([^()\r\n]*\))*\))*\)(?:\{align=(?:left|center|right)(?: width=[0-9]+)?\})?/g;
    for (const match of form.body.matchAll(references)) {
      const from = match.index, to = from + match[0].length;
      if (start >= from && end <= to) {
        const original = match[0].replace(/\{align=[^}]+\}$/, '');
        field('body', form.body.slice(0, from) + (url ? `![${match[1]}](${url})` : original) + note + form.body.slice(to));
        setPreviewOpen(true);
        return;
      }
    }
    if (!url) throw new Error('请先把光标放进对应的 Markdown 图片语法。');
    field('body', form.body.slice(0, start) + `\n![图片说明](${url})${note}\n` + form.body.slice(end));
    setPreviewOpen(true);
  }

  if (signedIn === null) return <p className="detail muted">正在检查登录状态…</p>;
  if (!signedIn) return <section className="login editor">
    <h1>管理后台</h1>
    <form onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget);
      void run(async () => { await api('/api/login', 'POST', { password: data.get('password') }); setSignedIn(true); });
    }}>
      <label>管理员密码<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary" disabled={busy}>登录</button>
      {error && <p className="editor-feedback" role="alert">{error}</p>}
    </form>
  </section>;

  return <section className="admin">
    <header className="admin-heading admin-masthead"><h1>管理后台</h1><button type="button" disabled={busy} onClick={() => void run(async () => {
      await api('/api/logout', 'POST'); setSignedIn(false); setForm(null); setEntries([]);
    })}>退出登录</button></header>
    <nav className="admin-sections" aria-label="管理模块">
      <Link href="/admin/projects" aria-current={group === 'projects' ? 'page' : undefined}><strong>项目管理</strong><span>作品、标签和下载入口</span></Link>
      <Link href="/admin/articles" aria-current={group === 'articles' ? 'page' : undefined}><strong>文章管理</strong><span>撰写与发布 Markdown 文章</span></Link>
      <Link href="/admin/about" aria-current={aboutSettings ? 'page' : undefined}><strong>关于设置</strong><span>站点昵称、跳转链接和轮播图片</span></Link>
    </nav>
    {error && !remove && <p className="editor-feedback" role="alert">{error}</p>}
    {aboutSettings && about && <form className="editor" onSubmit={event => {
      event.preventDefault();
      void run(async () => {
        setAbout(await api<AboutLinks>('/api/about-links', 'PUT', about));
        router.refresh();
        show('保存成功', '关于设置已更新。');
      });
    }}>
      <h2>关于设置</h2>
      <label>网站所有者昵称<input value={about.ownerName ?? ''} placeholder={defaultOwnerName} maxLength={32} disabled={busy} onChange={event => setAbout({ ...about, ownerName: event.target.value })} /></label>
      <label>导航栏「关于」<input value={about.navUrl} placeholder="https://… 或 /articles" maxLength={2048} disabled={busy} onChange={event => setAbout({ ...about, navUrl: event.target.value })} /></label>
      <label>首页轮播「关于我」<input value={about.carouselUrl} placeholder="https://… 或 /articles" maxLength={2048} disabled={busy} onChange={event => setAbout({ ...about, carouselUrl: event.target.value })} /></label>
      <p className="muted">留空时跳转到首页个人介绍。</p>
      <fieldset className="logo-settings">
        <legend>首页轮播图片</legend>
        {about.portraitUrl && <img className="portrait-preview" src={about.portraitUrl} alt="关于我轮播图片预览" />}
        <div className="markdown-tools">
          <button type="button" disabled={busy} onClick={() => portraitFile.current?.click()}>{about.portraitUrl ? '更换图片' : '上传图片'}</button>
          {about.portraitUrl && <button type="button" disabled={busy} onClick={() => setAbout({ ...about, portraitUrl: '' })}>移除图片</button>}
        </div>
        <input ref={portraitFile} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => {
          const selected = event.target.files?.[0];
          event.target.value = '';
          if (selected) void run(async () => setAbout({ ...about, portraitUrl: await uploadImage(selected) }));
        }} />
        <p className="muted">PNG、JPEG 或 WebP，最大 900 KB。保存后会显示在公开首页。</p>
      </fieldset>
      <div className="actions"><button className="primary" disabled={busy}>保存设置</button></div>
    </form>}
    {group && <div className={form ? 'admin-grid' : ''}>
      <section className="admin-list"><div className="admin-heading"><h2>{area}列表</h2><button disabled={busy} type="button" onClick={() => edit()}>{area === '文章' ? '写文章' : '新建项目'}</button></div>
        <div id="entry-list">{entries.length === 0 && <p className="muted">暂无内容。</p>}
          {entries.map(entry => <div className="admin-entry" key={entry.id}>
            <button className="admin-entry-edit" type="button" disabled={busy} aria-pressed={form?.id === entry.id} onClick={() => edit(entry)}>
              <strong>{entry.title}</strong><span>{kinds[entry.type]} · {entry.status === 'published' ? '已发布' : '草稿'}</span>
            </button>
            <button className="danger" type="button" aria-label={'删除 ' + entry.title} disabled={busy} onClick={() => {
              setError(''); setRemove(entry); confirm.current?.showModal();
            }}>删除</button>
          </div>)}
        </div>
      </section>
      {form && <form className="editor" onSubmit={save}>
        <h2>{form.id ? '编辑' : '新建'}{area}</h2>
        <label>标题<input value={form.title} required maxLength={100} onChange={event => field('title', event.target.value)} /></label>
        {group === 'projects' && <label>类别<select value={form.type} onChange={event => field('type', event.target.value)}>
          {(['website','software','plugin'] as const).map(kind => <option key={kind} value={kind}>{kinds[kind]}</option>)}
        </select></label>}
        {group === 'projects' && <fieldset className="logo-settings">
          <legend>项目 Logo</legend>
          {form.logo && <img className="logo-preview" src={form.logo} alt="项目 Logo 预览" />}
          <div className="markdown-tools">
            <button type="button" disabled={busy} onClick={() => logoFile.current?.click()}>{form.logo ? '更换 Logo' : '上传 Logo'}</button>
            {form.logo && <button type="button" disabled={busy} onClick={() => field('logo', '')}>移除 Logo</button>}
          </div>
          <input ref={logoFile} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => {
            const selected = event.target.files?.[0];
            event.target.value = '';
            if (selected) void run(async () => {
              field('logo', await uploadImage(selected));
            });
          }} />
          <p className="muted">支持 PNG、JPEG、WebP，最大 900 KB。</p>
        </fieldset>}
        <label>简介<input value={form.summary} required maxLength={240} onChange={event => field('summary', event.target.value)} /></label>
        <label>标签（逗号分隔）<input value={form.tags} onChange={event => field('tags', event.target.value)} /></label>
        <label>{area === '文章' ? '正文' : '项目说明'}（Markdown）<textarea ref={textarea} value={form.body} rows={10} required={group === 'articles'} maxLength={40000} readOnly={busy} onChange={event => field('body', event.target.value)} /></label>
        <div className="markdown-tools">
          <button type="button" disabled={busy} onClick={() => file.current?.click()}>插入图片</button>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => {
            const selected = event.target.files?.[0]; event.target.value = '';
            if (selected) void run(async () => {
              updateImage(await uploadImage(selected));
            });
          }} />
          <button type="button" disabled={busy} aria-expanded={previewOpen} aria-controls="markdown-preview" onClick={() => setPreviewOpen(!previewOpen)}>{previewOpen ? '收起预览' : '预览说明'}</button>
        </div>
        <fieldset className="image-settings"><legend>图片设置</legend>
          <label>对齐<select value={align} onChange={event => setAlign(event.target.value)}><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label>
          <label>宽度（px）<input value={width} maxLength={4} inputMode="numeric" placeholder="自动" onChange={event => setWidth(event.target.value)} /></label>
          <button type="button" disabled={busy} onClick={() => void run(async () => updateImage())}>应用到当前图片</button>
        </fieldset>
        {previewOpen && <section id="markdown-preview" className="markdown-preview" aria-label="正文预览">
          <strong>正文预览</strong>
          {preview && 'html' in preview ? <div className="markdown" dangerouslySetInnerHTML={{ __html: preview.html }} />
            : <p role="status">{preview && 'error' in preview ? preview.error : '正在生成预览…'}</p>}
        </section>}
        {group === 'projects' && ([['website', '项目网站或插件页面'], ['github', 'GitHub 源码'], ['download', '下载页面']] as const).map(([key, label]) =>
          <label key={key}>{label}<input type="url" value={form[key]} onChange={event => field(key, event.target.value)} /></label>)}
        <div className="actions">
          <button type="submit" value="draft" disabled={busy}>{form.status === 'published' ? '撤回为草稿' : '保存草稿'}</button>
          <button type="submit" className="primary" value="published" disabled={busy}>{form.status === 'published' ? '保存并保持发布' : '发布'}</button>
          <button type="button" disabled={busy} onClick={() => setForm(null)}>取消</button>
          {form.status === 'published' && <Link className="button" href={pathFor(form)}>查看发布页</Link>}
        </div>
      </form>}
    </div>}
    <dialog ref={confirm} className="admin-dialog" aria-labelledby="remove-heading" onClose={() => setRemove(null)} onCancel={event => { if (busy) event.preventDefault(); }}>
      <h2 id="remove-heading">删除{area}</h2><p>确定永久删除「{remove?.title}」？</p>
      {error && remove && <p className="editor-feedback" role="alert">{error}</p>}
      <div className="actions"><button type="button" disabled={busy} onClick={() => confirm.current?.close()}>取消</button>
        <button type="button" className="danger" disabled={busy || !remove} onClick={() => {
          if (!remove) return;
          void run(async () => {
            await api(endpoint + '/' + remove.id, 'DELETE');
            setEntries(rows => rows.filter(row => row.id !== remove.id));
            if (form?.id === remove.id) setForm(null);
            confirm.current?.close();
            show('删除成功', `「${remove.title}」已删除。`);
          });
        }}>确认删除</button></div>
    </dialog>
    <dialog ref={success} className="admin-dialog" aria-labelledby="success-heading">
      <h2 id="success-heading">{notice.title}</h2><p>{notice.body}</p><form method="dialog"><button className="primary">确定</button></form>
    </dialog>
  </section>;
}
