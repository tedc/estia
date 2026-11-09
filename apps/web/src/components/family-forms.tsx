import type { ReactNode } from 'react';
import { PrintPage } from '@/components/print-sheet';

/**
 * The paper forms of the family (HYB-5), on the A4 page of HYB-1: the pickup delegation with the
 * space for the copy of the delegate's identity document, the request of a standing permission,
 * the request of an early exit. Each one is a list of lines to fill in, then the signature of the
 * guardian; the office records it in the register once signed. Put them inside a `PrintSheet`.
 */
export type FamilyForm = 'pickup_delegation' | 'standing_permission' | 'early_exit';

export interface FamilyFormProps {
  form: FamilyForm;
  school?: string | null;
  /** The student's full name, already written on the form. */
  student: string;
  /** The class, if known. */
  className?: string | null;
}

const TITLES: Record<FamilyForm, string> = {
  pickup_delegation: 'Delega al ritiro dello studente minorenne',
  standing_permission: 'Richiesta di permesso permanente di entrata o uscita',
  early_exit: 'Richiesta di uscita anticipata',
};

const LINES: Record<FamilyForm, readonly string[]> = {
  pickup_delegation: [
    'Persona delegata (nome e cognome)',
    'Documento di riconoscimento (tipo e numero)',
    'Valida dal',
    'Valida fino al (facoltativo)',
  ],
  standing_permission: [
    'Entrata posticipata o uscita anticipata',
    'Giorni della settimana',
    'Ora',
    'Dal',
    'Al',
    'Motivo (per esempio l’orario del trasporto)',
  ],
  early_exit: ['Giorno', 'Ora dell’uscita', 'Chi ritira lo studente', 'Motivo (facoltativo)'],
};

/** What the guardian declares, above the signature. */
const DECLARATIONS: Record<FamilyForm, string> = {
  pickup_delegation:
    'Il sottoscritto genitore o tutore delega la persona indicata a ritirare lo studente da scuola, sollevando la scuola da ogni responsabilità dal momento del ritiro. Allega la copia del documento della persona delegata.',
  standing_permission:
    'Il sottoscritto genitore o tutore chiede che lo studente entri o esca all’ora indicata nei giorni indicati, per il periodo indicato. La richiesta è valida quando la presidenza la concede.',
  early_exit:
    'Il sottoscritto genitore o tutore chiede che lo studente esca prima della fine delle lezioni nel giorno e all’ora indicati.',
};

function Lines({ children }: { children: ReactNode }) {
  return <p style={{ marginTop: '18pt' }}>{children}</p>;
}

/** One printable form of the family, on its own A4 page. */
export function FamilyFormPage({ form, school, student, className }: FamilyFormProps) {
  return (
    <PrintPage
      school={school}
      title={TITLES[form]}
      subtitle={[`Studente: ${student}`, className ? `Classe ${className}` : null]
        .filter(Boolean)
        .join(' · ')}
      columns={['Voce', 'Da compilare']}
      signature={false}
      rows={LINES[form].map((line) => ({ key: line, cells: [line, ''] }))}
    >
      <p style={{ marginTop: '12pt' }}>{DECLARATIONS[form]}</p>
      {form === 'pickup_delegation' ? (
        <div
          role="img"
          aria-label="Spazio per la copia del documento di riconoscimento"
          style={{
            border: '1px dashed #666',
            height: '150pt',
            marginTop: '12pt',
            padding: '6pt',
          }}
        >
          Copia del documento di riconoscimento della persona delegata (fronte e retro)
        </div>
      ) : null}
      <Lines>Genitore o tutore (nome e cognome): ______________________________</Lines>
      <Lines>Data: ________________ Firma: ______________________________</Lines>
      <Lines>
        Riservato alla scuola. Registrato nel registro il ________________ da
        ______________________________
      </Lines>
    </PrintPage>
  );
}
