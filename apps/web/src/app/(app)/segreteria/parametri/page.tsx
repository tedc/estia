'use client';

import {
  AssessmentLimitsSchema,
  AssessmentSettingsSchema,
  BODY_KINDS,
  BodySchema,
  ConvocationSettingsSchema,
  DeliberationSchema,
  GuardianSettingsSchema,
  OrganisationSettingsSchema,
  PlanDeadlinesSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { ASSESSMENT_KIND_LABELS, BODY_KIND_LABELS, formatDate } from '@/lib/format';
import { AssessmentPaperBlock } from './assessment-paper-block';
import { ClassExitClearanceBlock } from './class-exit-clearance-block';
import { ClientAccessBlock } from './client-access-block';
import { CollegialSignaturesBlock } from './collegial-signatures-block';
import { CommunicationSettingsBlock } from './communication-settings-block';
import { DelegationSettingsBlock } from './delegation-settings-block';
import { DeliberationSettingsBlock } from './deliberation-settings-block';
import { DisciplinePaperBlock } from './discipline-paper-block';
import { EmergencyProtocolBlock } from './emergency-protocol-block';
import { FamilyActsBlock } from './family-acts-block';
import { JustificationSettingsBlock } from './justification-settings-block';
import { MeetingReminderBlock } from './meeting-reminder-block';
import { MinutesModelBlock } from './minutes-model-block';
import { NoteCategoriesBlock } from './note-categories-block';
import { NotificationDefaultsBlock } from './notification-defaults-block';
import { PaperRegisterBlock } from './paper-register-block';
import { PersonalMinutesBlock } from './personal-minutes-block';
import { PlanReminderBlock } from './plan-reminder-block';
import { PlanSignNoticeBlock } from './plan-sign-notice-block';
import { PlanSignatureSettingsBlock } from './plan-signature-settings-block';
import { PlanSignaturesBlock } from './plan-signatures-block';
import { PreservationSettingsBlock } from './preservation-settings-block';
import { PushSettingsBlock } from './push-settings-block';
import { RecoveryOptOutBlock } from './recovery-opt-out-block';
import { RefundSettingsBlock } from './refund-settings-block';
import { AnnulOthersBlock, RegisterSettingsBlock } from './register-settings-block';
import { ReligionJudgementsBlock } from './religion-judgements-block';
import { RiskSettingsBlock } from './risk-settings-block';
import { ScrutinySettingsBlock } from './scrutiny-settings-block';
import { SecondFactorBlock } from './second-factor-block';
import { SessionSettingsBlock } from './session-settings-block';
import { StaffAbsencesBlock } from './staff-absences-block';
import { StaffCertificatesSettingsBlock } from './staff-certificates-block';
import { StaffDecidersBlock } from './staff-deciders-block';
import { StaffRequestChannelsBlock } from './staff-request-channels-block';
import { StudentAthletesBlock } from './student-athletes-block';
import { SubjectAbsencesBlock } from './subject-absences-block';
import { TabelloneSettingsBlock } from './tabellone-settings-block';
import { TextbookCapsBlock } from './textbook-caps-block';
import { TextbookListBlock } from './textbook-list-block';
import { TextbookPublicationBlock } from './textbook-publication-block';

const DEADLINES = [
  ['peiInitial', 'PEI, approvazione iniziale'],
  ['peiInterim', 'PEI, verifica intermedia'],
  ['peiFinal', 'PEI, verifica finale'],
  ['pdpInitial', 'PDP, approvazione'],
  ['pfiInitial', 'PFI, approvazione'],
  ['pfiFinal', 'PFI, revisione finale'],
] as const;

/**
 * The parameters the presidenza decides: limits on assessments (with the deliberation of the
 * teachers' board) and which kinds of assessment count in them, what guardians of an adult student see, the companions of a trip, when
 * absences and dropping out are flagged, for which reasons a student has their own monte ore, who decides ferie and permits, who publishes
 * communications to whom, the deadlines of PEI, PDP and PFI, how the register notifies whoever
 * has not chosen, what a push says on the lock screen, the reminder of a booked meeting, the categories of note, the regulations of the collegial bodies (who reads
 * which register of deliberations), the notice for convening the collegial bodies (one for the
 * school, another for a kind of body), the model of the minutes of a scrutinio, for how many days
 * the topic of a lesson may be corrected, where hours are signed and who saves the roll call of an
 * evacuation (the register on paper), the scale of the judgements of religion and of the
 * alternative activity, how the tabellone published to the families reads, how the adopted books
 * are published and exported, how the daily register of protocol goes to preservation, how paid
 * notices are refunded.
 * The calendar and the hours for messages have their own pages.
 */
export default function SchoolSettingsPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year } = useCurrentYear();
  const { data, error, reload } = useLoad(async () => {
    const [deadlines, limits, counted, guardians, organisation, convocation, bodies] =
      await Promise.all([
        call('/school/plan-deadlines', { schema: PlanDeadlinesSchema }).catch(() => null),
        call('/school/assessment-limits', { schema: AssessmentLimitsSchema }),
        call('/school/assessment-settings', { schema: AssessmentSettingsSchema }),
        call('/school/guardian-settings', { schema: GuardianSettingsSchema }),
        call('/school/organisation-settings', { schema: OrganisationSettingsSchema }),
        call('/school/convocation-settings', { schema: ConvocationSettingsSchema }),
        year
          ? call(`/bodies?schoolYearId=${year.id}`, { schema: z.array(BodySchema) })
          : Promise.resolve([]),
      ]);
    const boards = bodies.filter((b) => b.kind === 'teachers_board' && !b.cancellation);
    const deliberations = (
      await Promise.all(
        boards.map((b) =>
          call(`/bodies/${b.id}/deliberations`, { schema: z.array(DeliberationSchema) }).catch(
            () => [],
          ),
        ),
      )
    )
      .flat()
      .filter((d) => d.outcome === 'approved' && !d.cancellation);
    return { deadlines, limits, counted, guardians, organisation, convocation, deliberations };
  }, [call, year?.id]);

  async function post(path: string, body: unknown, done: string) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void reload();
  }

  /** The school's notice, then the notice of each kind (blank: the school's). */
  async function saveNotice(f: FormData) {
    if (!data) return;
    const schoolDays = Number(f.get('convocationNoticeDays'));
    const noticeDaysByKind = Object.fromEntries(
      BODY_KINDS.flatMap((kind) => {
        const v = String(f.get(`notice-${kind}`) ?? '').trim();
        return v ? [[kind, Number(v)]] : [];
      }),
    );
    const saved = await toast.run(async () => {
      if (schoolDays !== data.organisation.convocationNoticeDays)
        await call('/school/organisation-settings', {
          method: 'POST',
          body: { ...data.organisation, convocationNoticeDays: schoolDays },
        });
      return call('/school/convocation-settings', {
        method: 'POST',
        body: { noticeDaysByKind },
      });
    }, 'Preavviso delle convocazioni salvato');
    if (saved) void reload();
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      <PageHead
        title="Parametri della scuola"
        subtitle="Le scelte della scuola che il registro applica: ognuna resta registrata con chi l’ha fatta"
      />
      {!can.presidenza ? (
        <p className="callout" style={{ marginTop: 16 }}>
          Li cambia la presidenza: qui puoi solo vederli.
        </p>
      ) : null}
      <div className="cols">
        <Block
          title="Verifiche"
          hint={
            data.limits.deliberation
              ? `In vigore dalla ${data.limits.deliberation.reference}`
              : 'Valori predefiniti del registro'
          }
        >
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const week = String(f.get('maxPerWeek') ?? '');
              void post(
                '/school/assessment-limits',
                {
                  maxPerDay: Number(f.get('maxPerDay')),
                  maxPerWeek: week ? Number(week) : null,
                  deliberationId: String(f.get('deliberationId')),
                },
                'Limiti delle verifiche salvati',
              );
            }}
          >
            <div className="form-row">
              <label className="field">
                Verifiche al giorno, al massimo
                <input
                  type="number"
                  name="maxPerDay"
                  min={1}
                  max={10}
                  required
                  defaultValue={data.limits.maxPerDay}
                />
              </label>
              <label className="field">
                Alla settimana (vuoto = senza limite)
                <input
                  type="number"
                  name="maxPerWeek"
                  min={1}
                  max={30}
                  defaultValue={data.limits.maxPerWeek ?? ''}
                />
              </label>
            </div>
            <SelectField
              label="Delibera del collegio che li stabilisce"
              name="deliberationId"
              required
              defaultValue={data.limits.deliberation?.id ?? undefined}
              options={data.deliberations.map((d) => [d.id, `${d.reference}: ${d.title}`] as const)}
            />
            {data.deliberations.length === 0 ? (
              <p className="label">
                Nessuna delibera approvata del collegio dei docenti: registrala prima in «Organi
                collegiali».
              </p>
            ) : null}
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza || data.deliberations.length === 0}
            >
              Salva
            </button>
          </form>
        </Block>
        <Block
          title="Verifiche che contano nei limiti"
          hint="Quelle di un altro tipo si programmano sempre"
        >
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void post(
                '/school/assessment-settings',
                { countedKinds: f.getAll('countedKinds').map(String) },
                'Tipi di verifica salvati',
              );
            }}
          >
            <fieldset className="field">
              <legend>Contano nel limite al giorno e alla settimana</legend>
              {Object.entries(ASSESSMENT_KIND_LABELS).map(([kind, label]) => (
                <Checkbox
                  key={kind}
                  name="countedKinds"
                  value={kind}
                  defaultChecked={data.counted.countedKinds.includes(
                    kind as (typeof data.counted.countedKinds)[number],
                  )}
                  disabled={!can.presidenza}
                >
                  {label}
                </Checkbox>
              ))}
            </fieldset>
            <p className="label">
              Una verifica di un gruppo (una lingua, un’articolazione) conta solo per i suoi
              studenti.
            </p>
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza}
            >
              Salva
            </button>
          </form>
        </Block>
        <AssessmentPaperBlock />
        <Block title="Studenti maggiorenni">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void post(
                '/school/guardian-settings',
                {
                  adultGuardianAccess: String(f.get('adultGuardianAccess')),
                  adultGuardiansCanJustify: f.get('adultGuardiansCanJustify') === 'on',
                  adultStudentsChoose: f.get('adultStudentsChoose') === 'on',
                },
                'Regole per i maggiorenni salvate',
              );
            }}
          >
            <SelectField
              label="Che cosa vedono i genitori di uno studente maggiorenne"
              name="adultGuardianAccess"
              defaultValue={data.guardians.adultGuardianAccess}
              options={[
                ['full', 'Tutto il registro'],
                ['communications_only', 'Solo le comunicazioni'],
                ['none', 'Niente'],
              ]}
            />
            <Checkbox
              name="adultGuardiansCanJustify"
              defaultChecked={data.guardians.adultGuardiansCanJustify}
            >
              I genitori possono ancora giustificare
            </Checkbox>
            <Checkbox
              name="adultStudentsChoose"
              defaultChecked={data.guardians.adultStudentsChoose ?? true}
            >
              Lo studente maggiorenne sceglie da sé che cosa vedono i suoi genitori
            </Checkbox>
            <p className="label">
              La scelta dello studente, voce per voce (registro, comunicazioni), prende il posto
              della regola della scuola per lui; ogni scelta resta registrata.
            </p>
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza}
            >
              Salva
            </button>
          </form>
        </Block>
        <Block
          title="Uscite didattiche"
          hint="Accompagnatori che l’approvazione della presidenza richiede"
        >
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ratio = String(f.get('tripDisabilityCompanionRatio') ?? '');
              void post(
                '/school/organisation-settings',
                {
                  convocationNoticeDays: data.organisation.convocationNoticeDays,
                  studentsPerCompanion: Number(f.get('studentsPerCompanion')),
                  tripDisabilityCompanionRatio: ratio ? Number(ratio) : null,
                },
                'Regole delle uscite salvate',
              );
            }}
          >
            <label className="field">
              Studenti autorizzati per accompagnatore
              <input
                type="number"
                name="studentsPerCompanion"
                min={1}
                max={50}
                required
                defaultValue={data.organisation.studentsPerCompanion}
              />
            </label>
            <label className="field">
              Studenti con disabilità per accompagnatore in più (vuoto = nessuno in automatico)
              <input
                type="number"
                name="tripDisabilityCompanionRatio"
                min={1}
                max={50}
                aria-describedby="disability-companion-note"
                defaultValue={data.organisation.tripDisabilityCompanionRatio ?? ''}
              />
            </label>
            <p className="label" id="disability-companion-note">
              La C.M. 291/1992 (art. 8.2) chiede di designare un accompagnatore qualificato, non un
              rapporto fisso: con il campo vuoto la presidenza sceglie chi va, uscita per uscita.
            </p>
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza}
            >
              Salva
            </button>
          </form>
        </Block>
        <Block
          title="Preavviso delle convocazioni"
          hint="Giorni prima della seduta, come nel regolamento; meno solo con il motivo dell’urgenza"
        >
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              void saveNotice(new FormData(e.currentTarget));
            }}
          >
            <label className="field">
              Preavviso della scuola, in giorni
              <input
                type="number"
                name="convocationNoticeDays"
                min={0}
                max={60}
                required
                defaultValue={data.organisation.convocationNoticeDays}
              />
            </label>
            <fieldset className="form" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">
                Per tipo di organo, se il regolamento ne fissa un altro (vuoto = quello della
                scuola)
              </legend>
              <div className="form-row">
                {BODY_KINDS.map((kind) => (
                  <label key={kind} className="field">
                    {BODY_KIND_LABELS[kind] ?? kind}
                    <input
                      type="number"
                      name={`notice-${kind}`}
                      min={0}
                      max={60}
                      placeholder={String(data.organisation.convocationNoticeDays)}
                      defaultValue={data.convocation.noticeDaysByKind[kind] ?? ''}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza}
            >
              Salva il preavviso
            </button>
          </form>
        </Block>
        <RegisterSettingsBlock />
        <AnnulOthersBlock />
        <JustificationSettingsBlock />
        <ClassExitClearanceBlock />
        <PaperRegisterBlock />
        <RiskSettingsBlock />
        <PersonalMinutesBlock />
        <SubjectAbsencesBlock />
        <StaffDecidersBlock />
        <StaffCertificatesSettingsBlock />
        <StaffAbsencesBlock />
        <TextbookCapsBlock />
        <StaffRequestChannelsBlock />
        <DelegationSettingsBlock />
        <FamilyActsBlock />
        <CommunicationSettingsBlock />
        <Block title="Scadenze di PEI, PDP e PFI" hint="Giorno e mese, ogni anno">
          {data.deadlines ? (
            <form
              className="form"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const body = Object.fromEntries(
                  DEADLINES.map(([k]) => {
                    const v = String(f.get(k) ?? '');
                    return [k, v ? v.slice(5) : null];
                  }),
                );
                void post('/school/plan-deadlines', body, 'Scadenze salvate');
              }}
            >
              {DEADLINES.map(([k, label]) => (
                <DateField
                  key={k}
                  label={`${label} (ora il ${formatDate(`2000-${data.deadlines?.[k]}`).slice(0, 5)})`}
                  name={k}
                  defaultValue={`${new Date().getFullYear()}-${data.deadlines?.[k]}`}
                />
              ))}
              <button
                type="submit"
                className="btn small"
                style={{ width: 'fit-content' }}
                disabled={!can.presidenza}
              >
                Salva le scadenze
              </button>
            </form>
          ) : (
            <p className="label" style={{ marginTop: 12 }}>
              Le scadenze le vedono la presidenza e il referente per l’inclusione.
            </p>
          )}
        </Block>
        <PlanSignNoticeBlock />
        <PlanSignaturesBlock />
        <PlanSignatureSettingsBlock />
        <PlanReminderBlock />
        <NotificationDefaultsBlock />
        <PushSettingsBlock />
        <MeetingReminderBlock />
        <PreservationSettingsBlock />
        <NoteCategoriesBlock />
        <DisciplinePaperBlock />
        <DeliberationSettingsBlock />
        <CollegialSignaturesBlock />
        <ScrutinySettingsBlock />
        <MinutesModelBlock />
        <RecoveryOptOutBlock />
        <TextbookListBlock />
        <SecondFactorBlock />
        <ClientAccessBlock />
        <SessionSettingsBlock />
        <ReligionJudgementsBlock />
        <StudentAthletesBlock />
        <TabelloneSettingsBlock />
        <TextbookPublicationBlock />
        <EmergencyProtocolBlock />
        <RefundSettingsBlock />
      </div>
    </>
  );
}
