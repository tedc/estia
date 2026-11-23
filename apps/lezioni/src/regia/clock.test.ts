import { describe, expect, it } from 'vitest';
import { mmss, overrunNotice, plannedMinutes, readClock } from './clock';

describe('the clocks of the Regia', () => {
  it('writes minutes and seconds', () => {
    expect(mmss(0)).toBe('00:00');
    expect(mmss(187.9)).toBe('03:07');
    expect(mmss(3787)).toBe('1:03:07');
    expect(mmss(-5)).toBe('00:00');
  });

  it('reads the slide against its minutes, and writes the overrun in words', () => {
    expect(readClock(65, 3)).toEqual({ text: '01:05 / 3′', over: 0, overText: '', late: false });
    expect(readClock(180, 3).over).toBe(0);
    expect(readClock(190, 3)).toMatchObject({ over: 1, overText: '+1′ oltre', late: false });
    expect(readClock(300, 3)).toMatchObject({ over: 2, overText: '+2′ oltre', late: true });
    expect(readClock(65, null)).toEqual({ text: '01:05', over: null, overText: '', late: false });
    expect(readClock(65, 0).over).toBeNull();
  });

  it('sums the minutes of the lesson', () => {
    expect(plannedMinutes([{ minutes: 3 }, { minutes: null }, { minutes: 8 }])).toBe(11);
    expect(plannedMinutes([{ minutes: null }])).toBeNull();
  });

  it('announces the overrun once per slide', () => {
    let told: string | null = null;
    const first = overrunNotice('s1', 1, 3, told);
    expect(first.say).toBe('Tempo della slide finito: previsti 3′.');
    told = first.told;
    expect(overrunNotice('s1', 2, 3, told).say).toBe('');
    expect(overrunNotice('s1', 0, 3, null).say).toBe('');
    expect(overrunNotice('s2', 1, 5, told).say).toContain('5′');
  });
});
