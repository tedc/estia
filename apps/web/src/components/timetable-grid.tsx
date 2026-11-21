'use client';

import type { ReactNode } from 'react';
import { Scroll } from '@/components/ui';
import { todayIso, WEEKDAYS, weekdayOf } from '@/lib/format';
import type { SlotClock } from '@/lib/slots';

export interface GridItem {
  key: string;
  weekday: number;
  slot: number;
  content: ReactNode;
  tone?: 'plain' | 'test';
}

/** A weekly timetable: hours down, days across, today highlighted. A real table for readers. */
export function TimetableGrid({
  items,
  bells,
  days = 5,
  caption,
  emptyCell,
  slots,
}: {
  items: GridItem[];
  bells: SlotClock[];
  days?: number;
  caption: string;
  emptyCell?: (weekday: number, slot: number) => ReactNode;
  /** Hours of the longest day, when known (the generator's week); otherwise from the items. */
  slots?: number;
}) {
  const usedDays = Math.max(days, ...items.map((i) => i.weekday));
  const lastSlot = slots ?? Math.max(5, ...items.map((i) => i.slot), Math.min(bells.length, 8));
  const today = weekdayOf(todayIso());
  return (
    <Scroll style={{ marginTop: 12 }}>
      <table className="table" style={{ minWidth: 640 }}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Ora</th>
            {Array.from({ length: usedDays }, (_, i) => i + 1).map((d) => (
              // Today said in words too, not only in the accent colour (WCAG 1.4.1).
              <th
                key={d}
                scope="col"
                aria-current={d === today ? 'date' : undefined}
                style={d === today ? { color: 'var(--accent)' } : undefined}
              >
                {WEEKDAYS[d]}
                {d === today ? ' (oggi)' : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: lastSlot }, (_, i) => i + 1).map((slot) => (
            <tr key={slot}>
              <th scope="row" className="num" style={{ whiteSpace: 'nowrap' }}>
                {slot}ª
                <br />
                <span className="label">{bells[slot - 1]?.startsAt ?? ''}</span>
              </th>
              {Array.from({ length: usedDays }, (_, i) => i + 1).map((d) => {
                const here = items.filter((x) => x.weekday === d && x.slot === slot);
                return (
                  <td key={d} style={{ verticalAlign: 'top', minWidth: 110 }}>
                    {here.map((x) => (
                      <span key={x.key} className={`evt ${x.tone ?? 'plain'}`}>
                        {x.content}
                      </span>
                    ))}
                    {here.length === 0 && emptyCell ? emptyCell(d, slot) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}
