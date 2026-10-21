import { PageHead } from './ui';

/**
 * A screen whose API is still being written. It says what will be here and why it is not yet,
 * so nobody looks for it elsewhere; the task is in docs/gaps.md.
 */
export function ComingSoon({
  title,
  summary,
  items,
}: {
  title: string;
  summary: string;
  items: string[];
}) {
  return (
    <>
      <PageHead title={title} subtitle={summary} />
      <div className="callout plain" style={{ marginTop: 20, maxWidth: 680 }}>
        <div>
          <p>
            <strong>In preparazione.</strong> Il registro sta ricevendo le funzioni che servono a
            questa pagina: appena ci sono, compare qui.
          </p>
          <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
            {items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
