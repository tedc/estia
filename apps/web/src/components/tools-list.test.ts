import type { Tool } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { toolState } from './tools-list';

const tool = (over: Partial<Tool>): Tool => ({
  kind: 'assessment',
  name: 'Verifica',
  purpose: 'Componi le verifiche.',
  clientId: null,
  openUrl: null,
  scopes: [],
  mayConnect: true,
  accesses: [],
  ...over,
});

describe('the state of a tool on the page «Strumenti» (TOOL-3)', () => {
  it('says what to do when the school has not registered it', () => {
    expect(toolState(tool({}))).toMatchObject({ tag: 'Da registrare', tone: 'amber' });
  });

  it('says how to connect a registered tool, or who connects it', () => {
    const registered = tool({ clientId: 'apc_1', scopes: ['assessments.read'] });
    expect(toolState(registered).tag).toBe('Registrato');
    expect(toolState(registered).text).toContain('Leggere le tue verifiche e i loro studenti');
    expect(toolState({ ...registered, mayConnect: false }).text).toBe(
      'Registrato dalla scuola: lo collega chi ha il ruolo giusto.',
    );
  });

  it('puts the access given in words', () => {
    const connected = tool({
      clientId: 'apc_1',
      accesses: [
        {
          grantId: 'cgr_1',
          scopes: ['assessments.read', 'grade_proposals.write'],
          state: 'live',
          expiresAt: null,
          lastUsedAt: null,
        },
      ],
    });
    expect(toolState(connected)).toEqual({
      tag: 'Collegato',
      tone: 'green',
      text: 'Hai dato l’accesso: Leggere le tue verifiche e i loro studenti; Mandare voti proposti',
    });
  });
});
