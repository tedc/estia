import { NotFoundText } from '@/components/page-problems';

/** Any address the register does not have, in Italian (A11Y-2). */
export default function NotFound() {
  return (
    <main className="signin" id="contenuto">
      <div className="signin-card">
        <NotFoundText />
      </div>
    </main>
  );
}
