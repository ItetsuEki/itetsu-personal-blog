import { notFound } from 'next/navigation';
import Admin from './workspace';

export const metadata = { title: '管理后台', robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ section?: string[] }> }) {
  const [group, extra] = (await params).section || [];
  const valid = group === 'projects' || group === 'articles' ? group : undefined;
  if (extra || (group && !valid && group !== 'about')) notFound();
  return <Admin key={group ?? 'home'} group={valid} aboutSettings={group === 'about'} />;
}
