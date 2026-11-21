import { Injectable } from '@nestjs/common';
import type {
  ClassRules,
  CreatedResponse,
  SchoolLevelOverridesInput,
  SchoolLevelRulesList,
  SchoolLevelRulesView,
} from '@registro/contracts';
import { schoolLevelRules as schoolLevelRulesTable, type TenantTransaction } from '@registro/db';
import {
  appliesToLevel,
  checkSchoolLevelOverrides,
  isFinalYear,
  LEGAL_SCHOOL_LEVEL_RULES,
  newId,
  SCHOOL_LEVEL_CHANGEABLE,
  SCHOOL_LEVELS,
  type SchoolLevel,
  schoolLevelRuleSources,
  schoolLevelRules,
} from '@registro/domain';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import {
  classRulesOf,
  levelsInUse,
  overridesByLevel,
  overridesOf,
  schoolWideRulesOf,
} from './level-rules';

const FIELD_LABELS: Record<(typeof SCHOOL_LEVEL_CHANGEABLE)[number], string> = {
  judgementScale: 'la scala dei giudizi',
  behaviourScale: 'la scala dei giudizi del comportamento',
  passMark: 'la soglia della sufficienza',
  maxDebtSubjects: 'il numero massimo di materie con debito',
  civicEducationHours: 'le ore di educazione civica',
  orientationHours: 'le ore di orientamento',
  studentsPerCompanion: 'gli studenti per accompagnatore',
  dailyEvaluation: 'la valutazione delle prove di ogni giorno',
  dailyJudgementScale: 'la scala dei giudizi delle prove di ogni giorno',
  familyDailyJudgements: 'la scelta di cosa vede la famiglia dei giudizi',
};

/**
 * The rules of each school level in the school (ORD-3): read by the staff, changed by the
 * presidenza for what the law leaves to the school, every change in `audit_log`.
 */
@Injectable()
export class LevelRulesService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext): Promise<SchoolLevelRulesList> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const school = await schoolWideRulesOf(tx);
      const stored = await overridesByLevel(tx);
      const used = await levelsInUse(tx);
      return {
        levels: SCHOOL_LEVELS.map((level) =>
          view(level, used.has(level), school, overridesOf(stored.get(level))),
        ),
      };
    });
  }

  one(ctx: SchoolContext, level: SchoolLevel): Promise<SchoolLevelRulesView> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const stored = await overridesByLevel(tx);
      const used = await levelsInUse(tx);
      return view(
        level,
        used.has(level),
        await schoolWideRulesOf(tx),
        overridesOf(stored.get(level)),
      );
    });
  }

  classRules(ctx: SchoolContext, classGroupId: string): Promise<ClassRules> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const found = await classRulesOf(tx, classGroupId);
      if (!found) throw notFound('class_not_found', 'Classe inesistente.');
      return {
        classGroupId,
        schoolLevel: found.schoolLevel,
        year: found.year,
        isFinalYear: isFinalYear(found.rules, found.year),
        rules: plain<ClassRules['rules']>(found.rules),
      };
    });
  }

  /**
   * Replaces what the school changed for the level: a field left out or null goes back to the
   * school's own value (or the law's). Only what the law leaves to the school is accepted.
   */
  update(
    ctx: SchoolContext,
    level: SchoolLevel,
    input: SchoolLevelOverridesInput,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const checked = checkSchoolLevelOverrides(level, input);
    if (!checked.ok) {
      const what = FIELD_LABELS[checked.field];
      if (checked.reason === 'not_for_this_level' && checked.field === 'dailyJudgementScale')
        throw unprocessable(
          'not_for_this_level',
          'Una scala di giudizi per le prove serve solo se le prove si valutano con i giudizi.',
        );
      if (checked.reason === 'not_for_this_level')
        throw unprocessable(
          'not_for_this_level',
          `In questo ordine di scuola non c’è ${what}: la legge non lo prevede.`,
        );
      if (checked.reason === 'below_legal_minimum')
        throw unprocessable(
          'below_legal_minimum',
          `Per ${what} la legge fissa un minimo: non si può scendere sotto.`,
        );
      throw unprocessable('invalid_scale', `Per ${what} servono almeno due giudizi diversi.`);
    }
    const o = checked.overrides;
    const minutes = (hours: number | null | undefined) => (hours == null ? null : hours * 60);
    const stored = {
      judgementScale: o.judgementScale ? [...o.judgementScale] : null,
      behaviourScale: o.behaviourScale ? [...o.behaviourScale] : null,
      passMark: o.passMark == null ? null : o.passMark.toFixed(2),
      maxDebtSubjects: o.maxDebtSubjects ?? null,
      civicEducationMinutes: minutes(o.civicEducationHours),
      orientationMinutes: minutes(o.orientationHours),
      studentsPerCompanion: o.studentsPerCompanion ?? null,
      dailyEvaluation: o.dailyEvaluation ?? null,
      dailyJudgementScale: o.dailyJudgementScale ? [...o.dailyJudgementScale] : null,
      familyDailyJudgements: o.familyDailyJudgements ?? null,
    };
    return this.actions.write(ctx, async (tx) => {
      const id = await upsert(tx, ctx.schoolId, level, {
        ...stored,
        updatedAt: new Date(),
        updatedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'school.level_rules',
          targetId: id,
          details: { schoolLevel: level, ...stored },
        },
      };
    });
  }
}

type Values = Omit<
  typeof schoolLevelRulesTable.$inferInsert,
  'id' | 'schoolId' | 'schoolLevel' | 'createdAt'
>;

/** One row per school and level: written again on each change (a parameter, not an act). */
async function upsert(
  tx: TenantTransaction,
  schoolId: string,
  level: SchoolLevel,
  values: Values,
): Promise<string> {
  const [row] = await tx
    .insert(schoolLevelRulesTable)
    .values({ id: newId('schoolLevelRules'), schoolId, schoolLevel: level, ...values })
    // The id stays the first one: only the values are updated (the grants allow nothing else).
    .onConflictDoUpdate({
      target: [schoolLevelRulesTable.schoolId, schoolLevelRulesTable.schoolLevel],
      set: values,
    })
    .returning({ id: schoolLevelRulesTable.id });
  if (!row) throw new Error('school level rules row not written');
  return row.id;
}

/** The domain's readonly values as the plain JSON of the contract. */
function plain<R>(value: unknown): R {
  return JSON.parse(JSON.stringify(value)) as R;
}

function view(
  level: SchoolLevel,
  inUse: boolean,
  school: Awaited<ReturnType<typeof schoolWideRulesOf>>,
  overrides: ReturnType<typeof overridesOf>,
): SchoolLevelRulesView {
  const law = LEGAL_SCHOOL_LEVEL_RULES[level];
  const kept = Object.fromEntries(
    Object.entries(overrides).filter(([, v]) => v !== null && v !== undefined),
  );
  return plain<SchoolLevelRulesView>({
    schoolLevel: level,
    inUse,
    rules: schoolLevelRules(level, school, overrides),
    law,
    overrides: kept,
    changeable: SCHOOL_LEVEL_CHANGEABLE.filter((f) => appliesToLevel(law, f)),
    sources: schoolLevelRuleSources(level),
  });
}
