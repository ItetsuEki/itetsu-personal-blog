import { Detail } from '../../detail';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Detail group="projects" id={(await params).id} />;
}
