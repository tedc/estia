import { describe, expect, it } from 'vitest';
import {
  checkBookingChannel,
  checkMeetingHeld,
  checkReportCardAcknowledgement,
  checkReportCardPaperReceipt,
  DEFAULT_MEETING_REPORT_CARD_POLICY,
  meetingReportCardPolicyOf,
  reportCardReceiptProgress,
  reportCardReceiptSummary,
} from './meeting-report-cards';

const at = '2026-11-08T08:00:00.000Z';
const later = '2026-11-08T10:00:00.000Z';

describe('the school chooses the forms of meetings and report cards', () => {
  it('starts with both, and reads an unknown value as both', () => {
    expect(DEFAULT_MEETING_REPORT_CARD_POLICY).toEqual({
      meetingBooking: 'both',
      reportCardReceipt: 'both',
    });
    expect(
      meetingReportCardPolicyOf({ meetingBooking: 'paper', reportCardReceipt: 'fax' }),
    ).toEqual({
      meetingBooking: 'paper',
      reportCardReceipt: 'both',
    });
  });
});

describe('booking a meeting', () => {
  it('lets the guardian book in the register and the staff book for them, as the school says', () => {
    expect(checkBookingChannel('both', 'guardian')).toEqual({ ok: true });
    expect(checkBookingChannel('both', 'on_behalf')).toEqual({ ok: true });
    expect(checkBookingChannel('register', 'guardian')).toEqual({ ok: true });
    expect(checkBookingChannel('register', 'on_behalf')).toEqual({
      ok: false,
      reason: 'on_behalf_booking_not_used',
    });
    expect(checkBookingChannel('paper', 'on_behalf')).toEqual({ ok: true });
    expect(checkBookingChannel('paper', 'guardian')).toEqual({
      ok: false,
      reason: 'register_booking_not_used',
    });
  });

  it('marks a meeting held once, only when its time has come', () => {
    const base = {
      bookingCancelled: false,
      slotCancelled: false,
      heldAt: null,
      startsAt: new Date(at),
      now: new Date(later),
    };
    expect(checkMeetingHeld(base)).toEqual({ ok: true });
    expect(checkMeetingHeld({ ...base, now: new Date('2026-11-08T07:00:00Z') })).toEqual({
      ok: false,
      reason: 'meeting_not_started',
    });
    expect(checkMeetingHeld({ ...base, heldAt: new Date(later) })).toEqual({
      ok: false,
      reason: 'already_held',
    });
    expect(checkMeetingHeld({ ...base, slotCancelled: true })).toEqual({
      ok: false,
      reason: 'booking_cancelled',
    });
    expect(checkMeetingHeld({ ...base, bookingCancelled: true })).toEqual({
      ok: false,
      reason: 'booking_cancelled',
    });
  });
});

describe('the receipt of the pagella', () => {
  it('counts the register first, paper only where the school takes it', () => {
    const both = { acknowledgedAt: at, paperAt: later };
    expect(reportCardReceiptProgress(both, 'both')).toMatchObject({ where: 'register', at });
    expect(
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: later }, 'both'),
    ).toMatchObject({ where: 'paper', at: later });
    expect(
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: later }, 'register'),
    ).toMatchObject({ where: null, askInRegister: true, signOnPaper: false });
    expect(
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: null }, 'paper'),
    ).toMatchObject({ where: null, askInRegister: false, signOnPaper: true });
  });

  it('lets each person confirm once, in the register, a closed scrutinio', () => {
    const state = { closed: true, acknowledgedByMe: false };
    expect(checkReportCardAcknowledgement('both', state)).toEqual({ ok: true });
    expect(checkReportCardAcknowledgement('paper', state)).toEqual({
      ok: false,
      reason: 'register_receipt_not_used',
    });
    expect(checkReportCardAcknowledgement('register', { ...state, closed: false })).toEqual({
      ok: false,
      reason: 'scrutiny_open',
    });
    expect(
      checkReportCardAcknowledgement('register', { ...state, acknowledgedByMe: true }),
    ).toEqual({ ok: false, reason: 'already_acknowledged' });
  });

  it('records the paper handed over with a date between the closing and today', () => {
    const state = {
      closedOn: '2026-06-10',
      signedOn: '2026-06-15',
      today: '2026-06-20',
      marked: false,
    };
    expect(checkReportCardPaperReceipt('both', state)).toEqual({ ok: true });
    expect(checkReportCardPaperReceipt('register', state)).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkReportCardPaperReceipt('paper', { ...state, closedOn: null })).toEqual({
      ok: false,
      reason: 'scrutiny_open',
    });
    expect(checkReportCardPaperReceipt('paper', { ...state, signedOn: '2026-06-21' })).toEqual({
      ok: false,
      reason: 'signed_on_in_future',
    });
    expect(checkReportCardPaperReceipt('paper', { ...state, signedOn: '2026-06-09' })).toEqual({
      ok: false,
      reason: 'signed_on_too_early',
    });
    expect(checkReportCardPaperReceipt('paper', { ...state, marked: true })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
  });

  it('sums up a class: seen in the register, handed on paper, missing', () => {
    const progress = [
      reportCardReceiptProgress({ acknowledgedAt: at, paperAt: null }, 'both'),
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: at }, 'both'),
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: null }, 'both'),
      reportCardReceiptProgress({ acknowledgedAt: null, paperAt: null }, 'both'),
    ];
    expect(reportCardReceiptSummary(progress)).toEqual({
      total: 4,
      inRegister: 1,
      onPaper: 1,
      missing: 2,
    });
  });
});
