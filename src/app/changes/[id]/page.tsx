import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChangeScreen } from '~/client/modules/results/screens/ChangeScreen';
import { indexSite } from '~/client/shared/utils/Contestant';
import { isLocalMode } from '~/server/shared/http/functions/load-mode';
import { loadSite } from '~/server/shared/http/functions/load-site';

type ChangePageProps = {
  params: Promise<{ id: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return loadSite().changes.map((change) => ({ id: change.id }));
}

export async function generateMetadata({ params }: ChangePageProps): Promise<Metadata> {
  const { id } = await params;
  const change = loadSite().changes.find((item) => item.id === id);
  return { title: change ? `${change.repo}#${change.number}` : 'Pull request' };
}

export default async function ChangePage({ params }: ChangePageProps) {
  const { id } = await params;
  const site = loadSite();
  const change = site.changes.find((item) => item.id === id);
  if (!change) notFound();
  return <ChangeScreen change={change} index={indexSite(site)} isLocal={isLocalMode()} />;
}
