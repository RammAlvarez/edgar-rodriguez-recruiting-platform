import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ApiError } from '@platform/api-client';
import type { ChecklistItem } from '@platform/ui/document-checklist';
import { vi } from 'vitest';
import { CandidatesRepository, PeopleRepository } from '../data/recruiting-repositories';
import { DocumentReview } from './document-review';

describe('DocumentReview (review round 2)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('stops with the API message when the motivos cannot be loaded, instead of an empty list', async () => {
    const snack = { open: vi.fn() };
    const dialog = { open: vi.fn() };
    const people = { reject: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: CandidatesRepository, useValue: { reasons: () => Promise.reject(new ApiError(500, 'Falló el servidor.')) } },
        { provide: PeopleRepository, useValue: people },
        { provide: MatSnackBar, useValue: snack },
        { provide: MatDialog, useValue: dialog },
      ],
    });
    const item = { nameEs: 'INE', current: { id: 'd-1', status: 'delivered' } } as unknown as ChecklistItem;
    const reload = vi.fn();
    await TestBed.inject(DocumentReview).reject(item, reload);
    expect(dialog.open).not.toHaveBeenCalled();
    expect(people.reject).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Falló el servidor.', undefined, { duration: 6000 });
  });
});
