import type { Metadata } from 'next';
import { Scrivi } from '../../components/editor/scrivi';

export const metadata: Metadata = { title: 'Scrivi' };

/** `/scrivi/`: the editor of a lesson, one slide at a time (LEZ-11). */
export default function ScriviRoute() {
  return <Scrivi />;
}
