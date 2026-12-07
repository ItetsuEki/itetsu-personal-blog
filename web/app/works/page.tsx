import { Catalog } from '../catalog';
export const metadata = { title: '作品目录' };
export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string; tag?: string }> }) {
  return <Catalog group="projects" filters={await searchParams} />;
}
