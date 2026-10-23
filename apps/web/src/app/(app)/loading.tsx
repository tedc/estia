import { Loading } from '@/components/ui';

/** Shown by Next while the next page's code arrives: the same skeleton the pages use for data. */
export default function PageLoading() {
  return <Loading text="Apro la pagina…" rows={6} />;
}
