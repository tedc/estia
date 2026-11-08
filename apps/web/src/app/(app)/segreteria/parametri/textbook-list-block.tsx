'use client';

import { TextbookListSettingsSchema } from '@registro/contracts';
import type { FormEvent } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

/**
 * The book list of students and families (TXT-2): whether they see the recommended books too, and
 * whether they may keep the activation codes of the books in the register (only they see them).
 */
export function TextbookListBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/textbook-list-settings', { schema: TextbookListSettingsSchema }),
    [call],
  );

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      familiesSeeRecommended: f.get('familiesSeeRecommended') === 'on',
      activationCodes: f.get('activationCodes') === 'on',
    };
    const ok = await toast.run(
      () => call('/school/textbook-list-settings', { method: 'POST', body }),
      'Scelte sui libri di testo salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Libri di testo per studenti e famiglie"
      hint="Vedono i libri adottati della classe, con prezzo, totale e collegamento alla versione digitale"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form key={JSON.stringify(data)} className="form" style={{ marginTop: 12 }} onSubmit={save}>
          <Checkbox
            name="familiesSeeRecommended"
            defaultChecked={data.familiesSeeRecommended}
            disabled={!can.presidenza}
          >
            Mostra anche i libri consigliati, non solo gli obbligatori
          </Checkbox>
          <Checkbox
            name="activationCodes"
            defaultChecked={data.activationCodes}
            disabled={!can.presidenza}
          >
            Studenti e famiglie possono salvare i codici di attivazione dei libri (li vedono solo
            loro)
          </Checkbox>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!can.presidenza}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
