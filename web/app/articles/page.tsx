import { Catalog } from '../catalog';
export const metadata = { title: '开发手记' };
export default async function Page({ searchParams }: { searchParams: Promise<{ tag?: string }> }) {
  return <Catalog group="articles" filters={await searchParams} />;
}
