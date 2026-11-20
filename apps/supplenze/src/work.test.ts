import { readDocument, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { describe, expect, it } from 'vitest';
import {
  coverOfRegister,
  coverOfWork,
  dayText,
  deskRows,
  freeByHour,
  monthlyCounts,
  signatureCsv,
  signatureRows,
} from './day';
import { toWhom } from './labels';
import { SAMPLE_ABSENT, sampleDay, sampleSchoolFile, sampleTimetableCsv } from './sample';
import { importTimetable, readSchoolFile, schoolFileOf, timetableCsvOf } from './school';
import { substitutionsFile } from './tool';
import {
  applySchoolFile,
  applyTimetable,
  choose,
  fileDaysOf,
  loadSample,
  removeAbsence,
  setAbsence,
  unchoose,
} from './work';

// A Monday.
const MONDAY = '2026-11-23';

describe('the timetable from a CSV', () => {
  it('reads the register columns, with support posts and rooms', () => {
    const read = importTimetable(
      'classe;giorno;ora;materia;docente;sostegno;aula\n4B;lun;1;Italiano;A.Rossi@x.example;;Aula 12\n4B;1;1;Sostegno;b.verdi@x.example;sì;\n',
    );
    expect(read).toMatchObject({
      ok: true,
      rows: 2,
      classes: [{ id: '4B', name: '4ª B', section: 'B', room: 'Aula 12' }],
      teacherIds: ['a.rossi@x.example', 'b.verdi@x.example'],
    });
    expect(read.ok && read.lessons[1]).toMatchObject({ support: true, weekday: 1, slot: 1 });
  });

  it('says every error by line, and the clashes as the register does', () => {
    const read = importTimetable(
      'classe;giorno;ora;materia;docente\n4B;lun;1;Italiano;a@x.example\n4B;lun;1;Storia;b@x.example\nZZ;dom;15;;\n',
    );
    expect(read.ok).toBe(false);
    const messages = read.ok ? [] : read.messages;
    expect(messages.some((m) => m.startsWith('Riga 3: La classe ha già quell’ora'))).toBe(true);
    expect(messages.some((m) => m.startsWith('Riga 4: Classe non riconosciuta'))).toBe(true);
    expect(importTimetable('classe;giorno\n4B;1\n')).toMatchObject({
      ok: false,
      messages: [expect.stringContaining('Mancano le colonne: ora, materia, docente')],
    });
  });
});

describe('the school file', () => {
  it('refuses another file, an unknown criterion, a plesso not declared', () => {
    expect(readSchoolFile('{')).toMatchObject({ ok: false });
    expect(readSchoolFile('{"formato":"altro"}')).toMatchObject({ ok: false });
    const base = { formato: 'estia-supplenze-scuola', versione: 1 };
    expect(readSchoolFile(JSON.stringify({ ...base, versione: 9 }))).toMatchObject({
      ok: false,
      messages: [expect.stringContaining('più nuova')],
    });
    expect(
      readSchoolFile(JSON.stringify({ ...base, criteri: ['chi_mi_sta_simpatico'] })),
    ).toMatchObject({
      ok: false,
    });
    expect(
      readSchoolFile(JSON.stringify({ ...base, classi: [{ classe: '1A', plesso: 'Marte' }] })),
    ).toMatchObject({ ok: false, messages: ['classi: il plesso «Marte» non è tra i plessi.'] });
  });

  it('keeps the school order of criteria and of the types', () => {
    const read = readSchoolFile(
      JSON.stringify({
        formato: 'estia-supplenze-scuola',
        versione: 1,
        tipiDisposizione: ['Progetto', 'Potenziamento'],
        criteri: ['fewest_substitutions', 'availability_type'],
        disposizione: [{ docente: 'A@x.example', giorno: 'mer', ora: 2, tipo: 'potenziamento' }],
      }),
    );
    expect(read).toMatchObject({
      ok: true,
      school: {
        criteria: ['fewest_substitutions', 'availability_type'],
        availabilityTypes: [
          { id: 'progetto', name: 'Progetto' },
          { id: 'potenziamento', name: 'Potenziamento' },
        ],
        availability: [{ teacherId: 'a@x.example', weekday: 3, slot: 2, typeId: 'potenziamento' }],
      },
    });
  });
});

describe('the sample school', () => {
  it('goes through the real imports with no clash and gives a full day to cover', () => {
    expect(importTimetable(sampleTimetableCsv()).ok).toBe(true);
    expect(readSchoolFile(JSON.stringify(sampleSchoolFile(MONDAY))).ok).toBe(true);
    const work = loadSample(MONDAY);
    expect(work.date).toBe(MONDAY);
    expect(work.school.classes).toHaveLength(12);
    expect(work.school.campuses.map((c) => c.name)).toEqual(['Centrale', 'Succursale']);
    const cover = coverOfWork(work, MONDAY);
    const absent = new Set(cover.uncovered.map((h) => h.absentTeacherName));
    for (const name of SAMPLE_ABSENT.slice(0, 3)) expect(absent).toContain(name);
    expect(cover.uncovered.length).toBeGreaterThan(8);
    // Someone is proposed for most hours, with the reasons of the register.
    expect(cover.uncovered.filter((h) => h.candidates.length > 0).length).toBeGreaterThan(5);
    expect(cover.uncovered.flatMap((h) => h.candidates.flatMap((c) => c.reasons))).toContain(
      'available',
    );
    // 3B is on a trip: its teachers are freed.
    expect(cover.uncovered.flatMap((h) => h.candidates.filter((c) => c.freed))).not.toHaveLength(0);
  });

  it('moves a weekend to the next school day', () => {
    expect(sampleDay('2026-11-21')).toBe(MONDAY);
  });
});

describe('a day of work', () => {
  const work = loadSample(MONDAY);
  const first = () => coverOfWork(work, MONDAY).uncovered.find((h) => h.candidates.length > 0);

  it('assigns a substitute, takes it back, and spreads the load on the next days', () => {
    const hour = first();
    if (!hour) throw new Error('no hour');
    const best = hour.candidates[0]?.teacherId as string;
    const chosen = choose(work, MONDAY, {
      kind: 'cover',
      teachingId: hour.teachingId,
      slot: hour.slot,
      teacherId: best,
    });
    const after = coverOfWork(chosen, MONDAY);
    expect(after.covered).toMatchObject([{ teachingId: hour.teachingId, substituteId: best }]);
    // Not proposed again in the same hour.
    expect(
      after.uncovered
        .filter((h) => h.slot === hour.slot)
        .flatMap((h) => h.candidates.map((c) => c.teacherId)),
    ).not.toContain(best);
    expect(monthlyCounts(chosen, '2026-11-24')[best]).toBe(
      (work.school.substitutionsThisMonth[best] ?? 0) + 1,
    );
    const back = unchoose(chosen, MONDAY, hour);
    expect(coverOfWork(back, MONDAY).covered).toEqual([]);
  });

  it('takes the substitute off «a disposizione» in that hour, and a stale choice off the count', () => {
    const hour = first();
    if (!hour) throw new Error('no hour');
    const atDisposal = hour.candidates.find((c) => c.available);
    if (!atDisposal) throw new Error('no one at disposal');
    const chosen = choose(work, MONDAY, {
      kind: 'cover',
      teachingId: hour.teachingId,
      slot: hour.slot,
      teacherId: atDisposal.teacherId,
    });
    const names = (w: typeof work) =>
      freeByHour(w.school, w, MONDAY)
        .find((h) => h.slot === hour.slot)
        ?.teachers.map((t) => t.name);
    expect(names(work)).toContain(atDisposal.displayName);
    expect(names(chosen)).not.toContain(atDisposal.displayName);
    // The absence is marked again for other hours only: the choice no longer counts.
    const narrowed = setAbsence(chosen, MONDAY, {
      teacherId: hour.absentTeacherId,
      fromSlot: hour.slot === 1 ? 2 : 1,
      toSlot: hour.slot === 1 ? 2 : 1,
    });
    expect(monthlyCounts(narrowed, '2026-11-24')[atDisposal.teacherId] ?? 0).toBe(
      work.school.substitutionsThisMonth[atDisposal.teacherId] ?? 0,
    );
  });

  it('takes an absence back with its choices', () => {
    const hour = first();
    if (!hour) throw new Error('no hour');
    const chosen = choose(work, MONDAY, {
      kind: 'late_entry',
      teachingId: hour.teachingId,
      slot: hour.slot,
    });
    const back = removeAbsence(chosen, MONDAY, hour.absentTeacherId);
    expect(back.days[MONDAY]?.choices.some((c) => c.teachingId === hour.teachingId)).toBe(false);
    const again = setAbsence(back, MONDAY, {
      teacherId: hour.absentTeacherId,
      fromSlot: hour.slot,
      toSlot: hour.slot,
    });
    expect(
      coverOfWork(again, MONDAY).uncovered.filter(
        (h) => h.absentTeacherId === hour.absentTeacherId,
      ),
    ).toHaveLength(1);
  });

  it('prints the signature sheet and the desk sheet, never the reasons nor the absent on the desk', () => {
    const hour = first();
    if (!hour) throw new Error('no hour');
    const chosen = choose(work, MONDAY, {
      kind: 'cover',
      teachingId: hour.teachingId,
      slot: hour.slot,
      teacherId: hour.candidates[0]?.teacherId as string,
    });
    const cover = coverOfWork(chosen, MONDAY);
    const rows = signatureRows(cover);
    expect(rows.length).toBe(cover.uncovered.length + cover.covered.length + cover.resolved.length);
    expect(rows.find((r) => r.substitute !== '')?.absent).toBe(hour.absentTeacherName);
    const csv = signatureCsv(cover, true);
    expect(csv.split('\r\n')[0]).toBe('﻿Assente;Classe;Ora;In sostituzione;Nota;Firma');
    const desk = deskRows(chosen.school, cover);
    expect(JSON.stringify(desk)).not.toContain(hour.absentTeacherName);
    expect(desk.find((r) => !r.toWatch)).toMatchObject({
      className: hour.className,
      room: `Aula ${hour.classGroupId}`,
    });
    expect(dayText(chosen.school, cover, null)).toContain(
      `supplenza ${toWhom(hour.candidates[0]?.displayName ?? '')}`,
    );
  });

  it('keeps everything in its own file and in the school file', () => {
    const text = serializeDocument(wrapDocument(substitutionsFile, work));
    const read = readDocument(substitutionsFile, text);
    expect(read.ok && read.document.data).toEqual(work);
    // Back to the two files a school keeps, and in again: the same day.
    const csv = timetableCsvOf(work.school)
      .map((r) => r.join(';'))
      .join('\n');
    const file = JSON.stringify(schoolFileOf(work.school, fileDaysOf(work)));
    const empty = { ...substitutionsFile.empty(), date: MONDAY };
    const timed = applyTimetable(empty, csv);
    if (!timed.ok) throw new Error(timed.messages.join(' '));
    const again = applySchoolFile(timed.work, file);
    if (!again.ok) throw new Error(again.messages.join(' '));
    expect(coverOfWork(again.work, MONDAY)).toEqual(coverOfWork(work, MONDAY));
  });
});

describe('the register dashboard', () => {
  it('is shown with the same view as the tool’s own day', () => {
    const cover = coverOfRegister({
      date: MONDAY,
      covered: [],
      sheetSignatures: true,
      resolved: [],
      classChanges: [],
      uncovered: [
        {
          teachingId: 'tea_1',
          classGroupId: 'cls_1',
          className: '4ª B',
          subjectId: 'sub_1',
          subjectName: 'Italiano',
          slot: 2,
          durationMinutes: 60,
          absentTeacherId: 'usr_1',
          absentTeacherName: 'Prof. Rossi',
          contested: false,
          supportPost: false,
          candidates: [],
          anticipations: [],
          lateEntry: false,
          earlyExit: false,
        },
      ],
    } as never);
    expect(cover.uncovered[0]).toMatchObject({ className: '4ª B', candidates: [] });
  });
});
