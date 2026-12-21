import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationStart, Router } from '@angular/router';
import { ApiError } from '@platform/api-client';
import { Session } from '@platform/ui/session';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import type { InterviewDto } from '../data/api-types';
import { CandidatesRepository } from '../data/recruiting-repositories';
import { StageMove } from './stage-move';

/** StageMove with «Programar entrevista» replaced by a subject the test closes. */
class TestStageMove extends StageMove {
  readonly panels: Subject<InterviewDto | undefined>[] = [];

  protected override openInterviewPanel(): Subject<InterviewDto | undefined> {
    const panel = new Subject<InterviewDto | undefined>();
    this.panels.push(panel);
    return panel;
  }
}

function setUp(repo: Partial<Record<keyof CandidatesRepository, unknown>>) {
  const events = new Subject<unknown>();
  const router = { url: '/mis-candidatos/c-1', events };
  const action = new Subject<void>();
  const snack = { open: vi.fn(() => ({ onAction: () => action })) };
  const dialog = { open: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      TestStageMove,
      { provide: CandidatesRepository, useValue: repo },
      { provide: MatSnackBar, useValue: snack },
      { provide: MatDialog, useValue: dialog },
      { provide: Router, useValue: router },
      { provide: Session, useValue: { me: () => ({ role: 'administrator' }) } },
    ],
  });
  return { move: TestBed.inject(TestStageMove), router, events, snack, action, dialog };
}

const candidate = { id: 'c-1', displayName: 'Diana Garza', stage: 'contacted' as const };
const moved = { openingName: 'HEB – Cajero', hired: 0, headcountRequested: 1, emailedTo: null, interviewsCancelled: 0 };
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('StageMove (review round 1)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('stops with the API message when the motivos cannot be loaded, instead of an empty list', async () => {
    const { move, snack, dialog } = setUp({ reasons: () => Promise.reject(new ApiError(500, 'Falló el servidor.')) });
    expect(await move.move(candidate, 'discarded')).toBeNull();
    expect(dialog.open).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Falló el servidor.', undefined, { duration: 6000 });
  });

  it('warns once «Programar entrevista» is closed without saving, and «Programar» reopens it on the same page', async () => {
    const { move, snack, action } = setUp({ move: async () => moved, listInterviews: async () => [] });
    await move.move(candidate, 'interview');
    await settle();
    move.panels[0].next(undefined);
    move.panels[0].complete();
    expect(snack.open).toHaveBeenLastCalledWith('Diana Garza quedó en Entrevista sin entrevista programada.', 'Programar', { duration: 10000 });
    action.next();
    expect(move.panels).toHaveLength(2);
  });

  it('says nothing when a navigation closed the panel, and never reopens it on another page', async () => {
    const { move, snack, action, router, events } = setUp({ move: async () => moved, listInterviews: async () => [] });
    await move.move(candidate, 'interview');
    await settle();
    const toasts = snack.open.mock.calls.length;
    events.next(new NavigationStart(1, '/mis-vacantes'));
    move.panels[0].next(undefined);
    move.panels[0].complete();
    expect(snack.open.mock.calls.length).toBe(toasts);

    // Closed by hand, then the user went elsewhere before «Programar».
    await move.move(candidate, 'interview');
    await settle();
    move.panels[1].next(undefined);
    move.panels[1].complete();
    router.url = '/mis-vacantes';
    action.next();
    expect(move.panels).toHaveLength(2);
  });
});
