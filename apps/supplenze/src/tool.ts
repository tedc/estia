import { TOOL_SCOPES } from '@registro/contracts';
import { COVER_CRITERIA } from '@registro/domain/src/vocabulary';
import { type DocumentSpec, parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';
import { z } from 'zod';
import { emptySchool, type SchoolData } from './school';

/**
 * «Supplenze»: the substitutions dashboard. The settings of this deployment come from the
 * environment at build time (`.env.example` in this folder): without them the tool works alone.
 * A wrong value stops the build.
 */
export const config = parseToolConfig({
  registerApiUrl: process.env.NEXT_PUBLIC_REGISTER_API_URL,
  registerWebUrl: process.env.NEXT_PUBLIC_REGISTER_WEB_URL,
  registerClientId: process.env.NEXT_PUBLIC_REGISTER_CLIENT_ID,
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
});

export const tool: ToolDefinition = {
  kind: 'substitutions',
  name: 'Supplenze',
  tagline: 'Le supplenze del giorno, ora per ora',
  scopes: TOOL_SCOPES.substitutions,
  keeps: [
    'L’orario settimanale, i nomi dei docenti, le ore a disposizione e i criteri della scuola che importi tu da file.',
    'Chi è assente nel giorno e in quali ore, e le sostituzioni scelte: mai il motivo dell’assenza.',
    'Collegato al registro legge il cruscotto del giorno e lo tiene solo in questa pagina.',
    'Mai voti o dati delle famiglie.',
  ],
  config,
};

/** What the person who decides did on a day: absences, classes away, the choices for the hours. */
export interface DayWork {
  absences: { teacherId: string; fromSlot: number | null; toSlot: number | null }[];
  classesAway: { classGroupId: string; fromSlot: number | null; toSlot: number | null }[];
  choices: (
    | { kind: 'cover'; teachingId: string; slot: number; teacherId: string }
    | {
        kind: 'anticipation';
        teachingId: string;
        slot: number;
        teacherId: string;
        movedSlot: number;
      }
    | { kind: 'late_entry' | 'early_exit'; teachingId: string; slot: number }
  )[];
}

/** The work of the tool, version 2: the school from files and the days worked on. */
export interface SubstitutionsWork {
  title: string;
  school: SchoolData;
  /** The day on screen (YYYY-MM-DD); empty: today. */
  date: string;
  /** The plesso on screen; null: the whole school. */
  campusId: string | null;
  days: Record<string, DayWork>;
}

export const emptyDay = (): DayWork => ({ absences: [], classesAway: [], choices: [] });

const Slot = z.number().int().min(1).max(12);
const Span = { fromSlot: Slot.nullable(), toSlot: Slot.nullable() };
const Choice = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cover'), teachingId: z.string(), slot: Slot, teacherId: z.string() }),
  z.object({
    kind: z.literal('anticipation'),
    teachingId: z.string(),
    slot: Slot,
    teacherId: z.string(),
    movedSlot: Slot,
  }),
  z.object({ kind: z.enum(['late_entry', 'early_exit']), teachingId: z.string(), slot: Slot }),
]);
const DaySchema = z.object({
  absences: z.array(z.object({ teacherId: z.string(), ...Span })),
  classesAway: z.array(z.object({ classGroupId: z.string(), ...Span })),
  choices: z.array(Choice),
});
const Named = z.object({ id: z.string(), name: z.string() });
const SchoolSchema = z.object({
  name: z.string(),
  campuses: z.array(Named),
  teachers: z.array(Named),
  classes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      section: z.string(),
      campusId: z.string().nullable(),
      room: z.string().nullable(),
    }),
  ),
  lessons: z.array(
    z.object({
      teachingId: z.string(),
      weekday: z.number().int().min(1).max(7),
      slot: Slot,
      classGroupId: z.string(),
      teacherId: z.string(),
      subjectName: z.string(),
      support: z.boolean(),
      durationMinutes: z.number().int().positive(),
    }),
  ),
  availability: z.array(
    z.object({
      teacherId: z.string(),
      weekday: z.number().int().min(1).max(7),
      slot: Slot,
      typeId: z.string().nullable(),
    }),
  ),
  availabilityTypes: z.array(Named),
  // A criterion a newer tool added and this one does not know is dropped, not refused.
  criteria: z
    .array(z.string())
    .transform((list) =>
      list.filter((c): c is (typeof COVER_CRITERIA)[number] =>
        (COVER_CRITERIA as readonly string[]).includes(c),
      ),
    ),
  options: z.object({
    anticipations: z.boolean(),
    lateEntries: z.boolean(),
    earlyExits: z.boolean(),
    notifyFamilies: z.boolean(),
    anticipationSignature: z.enum(['own_subject', 'substitute']).catch('own_subject'),
  }),
  sheetSignatures: z.boolean(),
  owedMinutes: z.record(z.string(), z.number()),
  substitutionsThisMonth: z.record(z.string(), z.number()),
  bells: z.array(z.object({ slot: Slot, start: z.string(), end: z.string() })),
});
const WorkSchema = z.object({
  title: z.string().max(200),
  school: SchoolSchema,
  date: z.string(),
  campusId: z.string().nullable(),
  days: z.record(z.string(), DaySchema),
});

export const substitutionsFile: DocumentSpec<SubstitutionsWork> = {
  tool: 'substitutions',
  version: 2,
  empty: () => ({ title: '', school: emptySchool(), date: '', campusId: null, days: {} }),
  parse: (data) => {
    const parsed = WorkSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  },
  // Version 1 (TOOL-0) kept only the title.
  migrate: (data, fromVersion) => {
    if (fromVersion !== 1) return data;
    const title =
      data && typeof (data as { title?: unknown }).title === 'string'
        ? (data as { title: string }).title
        : '';
    return { title, school: emptySchool(), date: '', campusId: null, days: {} };
  },
};
