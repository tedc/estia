/**
 * The clocks of the Regia (LEZ-10): the time on the slide against its minutes, and the time of the
 * lesson, which starts at the first action and not when the page opens (a lesson is often opened ten
 * minutes early). An overrun is written, «+2′ oltre», not only coloured. Pure: the Regia passes the
 * seconds.
 */

/** «03:07»; past an hour «1:03:07». */
export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export interface ClockReading {
  /** «03:07 / 3′», or «03:07» without minutes. */
  text: string;
  /** The minutes over (started: 10 seconds over is 1), 0 within the time, null without minutes. */
  over: number | null;
  /** «+2′ oltre», or empty within the time. */
  overText: string;
  /** Over by half again the minutes: the Regia marks it more. */
  late: boolean;
}

export function readClock(seconds: number, minutes: number | null): ClockReading {
  const planned = minutes !== null && minutes > 0 ? minutes : null;
  const elapsed = Math.max(0, Math.floor(seconds));
  if (planned === null) return { text: mmss(elapsed), over: null, overText: '', late: false };
  const beyond = elapsed - planned * 60;
  const over = beyond > 0 ? Math.ceil(beyond / 60) : 0;
  return {
    text: `${mmss(elapsed)} / ${planned}′`,
    over,
    overText: over > 0 ? `+${over}′ oltre` : '',
    late: beyond > planned * 30,
  };
}

/** The minutes the slides declare, all together (null when none does). */
export function plannedMinutes(slides: readonly { minutes: number | null }[]): number | null {
  const total = slides.reduce((sum, s) => sum + (s.minutes && s.minutes > 0 ? s.minutes : 0), 0);
  return total > 0 ? total : null;
}

/**
 * What `aria-live` says about the overrun of the slide: once, when it starts, never again on the same
 * slide (a second a time would be noise). `told` is the slide already announced.
 */
export function overrunNotice(
  slideId: string | null,
  over: number | null,
  minutes: number | null,
  told: string | null,
): { say: string; told: string | null } {
  if (!slideId || !over || told === slideId) return { say: '', told };
  return { say: `Tempo della slide finito: previsti ${minutes}′.`, told: slideId };
}
