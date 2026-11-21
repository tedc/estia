'use client';

import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { DateField } from '@/components/fields';
import { addDays, capitalize, longDate, mondayOf, todayIso } from '@/lib/format';

const WEEKDAY = new Intl.DateTimeFormat('it-IT', { weekday: 'short', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const MONTH_NAME = new Intl.DateTimeFormat('it-IT', { month: 'long', timeZone: 'UTC' });
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

/**
 * The school week as a strip of days, the way a paper register is leafed through: one click for
 * a day of the week, arrows for the week before or after, the calendar for a day far away.
 */
export function DayStrip({
  date,
  onChange,
  saturday = false,
}: {
  date: string;
  onChange: (iso: string) => void;
  /** The school also works on Saturday (its timetable has Saturday hours). */
  saturday?: boolean;
}) {
  const today = todayIso();
  const monday = mondayOf(date);
  const days = Array.from({ length: saturday ? 6 : 5 }, (_, i) => addDays(monday, i));
  return (
    <nav className="daystrip" aria-label="Giorno del registro">
      <div className="daystrip-month">
        <strong>{capitalize(MONTH.format(at(date)))}</strong>
        <span className="label">{capitalize(longDate(date))}</span>
      </div>
      <div className="daystrip-week">
        <button
          type="button"
          className="daystrip-step"
          aria-label="Settimana precedente"
          onClick={() => onChange(addDays(date, -7))}
        >
          <CaretLeftIcon size={16} aria-hidden="true" />
        </button>
        <ol className="daystrip-days">
          {days.map((d) => (
            <li key={d}>
              <button
                type="button"
                className={`daystrip-day${d === today ? ' today' : ''}`}
                aria-current={d === date ? 'date' : undefined}
                onClick={() => onChange(d)}
              >
                <small>{WEEKDAY.format(at(d)).replace('.', '')}</small> <b>{Number(d.slice(8))}</b>
                <span className="sr-only">
                  {' '}
                  {MONTH_NAME.format(at(d))}
                  {d === today ? ', oggi' : ''}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="daystrip-step"
          aria-label="Settimana successiva"
          onClick={() => onChange(addDays(date, 7))}
        >
          <CaretRightIcon size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="daystrip-jump">
        {/* Always there: pressed on another day it brings the register to today, and focus
            stays on it instead of falling to the page (A11Y-7). */}
        <button
          type="button"
          className="btn small line"
          aria-disabled={date === today || undefined}
          onClick={() => {
            if (date !== today) onChange(today);
          }}
        >
          Oggi
          {date === today ? <span className="sr-only">, già mostrato</span> : null}
        </button>
        <DateField
          label="Giorno"
          hideLabel
          className="daystrip-picker"
          value={date}
          onChange={(d) => d && onChange(d)}
        />
      </div>
    </nav>
  );
}
