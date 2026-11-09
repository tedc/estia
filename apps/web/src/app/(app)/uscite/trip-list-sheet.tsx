import type { FieldTrip } from '@registro/contracts';
import { PrintPage, PrintSheet } from '@/components/print-sheet';
import { dateOfInstant, formatDate } from '@/lib/format';

/** What the register knows of a companion's duty of supervision, in words (HYB-2). */
export function commitmentText(c: FieldTrip['companions'][number]): string {
  const where = c.commitment?.where;
  if (where === 'register' && c.commitment?.at)
    return `obbligo di vigilanza assunto nel registro il ${formatDate(dateOfInstant(c.commitment.at))}`;
  if (where === 'paper')
    return c.paperCommitment
      ? `obbligo di vigilanza firmato sul foglio il ${formatDate(c.paperCommitment.signedOn)}`
      : 'obbligo di vigilanza firmato sul foglio';
  if (where) return 'obbligo di vigilanza assunto';
  return 'obbligo di vigilanza non ancora assunto';
}

/**
 * The list for the agency and the coach (HYB-2): the authorised participants, by name and class,
 * and the accompanying teachers with their duty of supervision. One A4 page.
 */
export function TripListSheet({
  school,
  trip,
  className,
  printedAt,
}: {
  school: string | null;
  trip: FieldTrip;
  className: (id: string) => string;
  printedAt?: string;
}) {
  const authorised = trip.participants
    .filter((p) => p.authorisation === 'accepted')
    .sort(
      (a, b) =>
        a.familyName.localeCompare(b.familyName, 'it') ||
        a.givenName.localeCompare(b.givenName, 'it'),
    );
  return (
    <PrintSheet>
      <PrintPage
        school={school}
        title={`Partecipanti autorizzati: ${trip.title}`}
        date={trip.startsOn}
        subtitle={
          trip.endsOn !== trip.startsOn
            ? `fino al ${formatDate(trip.endsOn)}, ${trip.destination}`
            : trip.destination
        }
        columns={['N.', 'Partecipante', 'Classe']}
        rows={authorised.map((p, i) => ({
          key: p.id,
          cells: [
            String(i + 1),
            `${p.familyName} ${p.givenName}`,
            p.classGroupId ? className(p.classGroupId) : '—',
          ],
        }))}
        signature={false}
        empty="Nessun partecipante ha ancora l’autorizzazione."
        printedAt={printedAt}
      >
        <h3>Accompagnatori</h3>
        {trip.companions.length === 0 ? (
          <p>Nessun accompagnatore.</p>
        ) : (
          <ul>
            {trip.companions.map((c) => (
              <li key={c.id}>
                {c.displayName}: {commitmentText(c)}
              </li>
            ))}
          </ul>
        )}
      </PrintPage>
    </PrintSheet>
  );
}
