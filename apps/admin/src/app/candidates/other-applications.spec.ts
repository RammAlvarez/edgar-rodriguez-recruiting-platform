import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { describe, expect, it, vi } from 'vitest';
import type { OtherApplicationDto } from '../data/api-types';
import { dateInWords, HireDialog, type HireData } from './hire-dialog';
import { closable, inProcessWarning, otherApplicationLine, otherOpeningName } from './other-applications';
import { othersClosedText } from './stage-move';

const app = (o: Partial<OtherApplicationDto>): OtherApplicationDto =>
  ({
    candidateId: null,
    openingName: 'LOGÍSTICA CUMBRES – Ayudante general',
    clientName: 'LOGÍSTICA CUMBRES',
    stage: 'interview',
    openingStatus: 'in_progress',
    recruiterName: 'Laura Treviño',
    nextInterviewAt: null,
    capturedAt: '2027-01-04',
    hiredAt: null,
    isOpen: true,
    ...o,
  }) as OtherApplicationDto;

describe('Otras postulaciones (PLAN D148)', () => {
  it('says who has it and what comes next', () => {
    expect(otherApplicationLine(app({}))).toBe('Reclutador: Laura Treviño · Capturado 04/01/2027');
    expect(otherApplicationLine(app({ stage: 'hired', hiredAt: '2027-01-11', isOpen: false }))).toBe('Reclutador: Laura Treviño · Ingresa 11/01/2027');
    expect(otherApplicationLine(app({ recruiterName: null, isOpen: false, openingStatus: 'cancelled' }))).toBe(
      'Sin reclutador · Capturado 04/01/2027 · Vacante cancelada',
    );
  });

  it('warns at capture when the person is in process elsewhere or was hired', () => {
    expect(inProcessWarning([app({})])).toBe('Ya está en proceso en LOGÍSTICA CUMBRES – Ayudante general con Laura Treviño.');
    expect(inProcessWarning([app({ openingName: 'HEB – Cajero', stage: 'hired', hiredAt: '2027-01-11', isOpen: false })])).toBe(
      'Contratado en HEB – Cajero (ingreso 11/01/2027).',
    );
    expect(inProcessWarning([app({ stage: 'discarded', isOpen: false })])).toBeNull();
    expect(closable([app({}), app({ stage: 'hired', isOpen: false })])).toHaveLength(1);
  });

  it('says «otra vacante» for an application out of the caller\'s scope (review round 1, D124)', () => {
    const outOfScope = app({ openingName: null, clientName: null });
    expect(otherOpeningName(outOfScope)).toBe('Otra vacante');
    expect(inProcessWarning([outOfScope])).toBe('Ya está en proceso en otra vacante con Laura Treviño.');
    expect(inProcessWarning([app({ openingName: null, stage: 'hired', hiredAt: '2027-01-11', isOpen: false })])).toBe(
      'Contratado en otra vacante (ingreso 11/01/2027).',
    );
  });

  it('counts the applications a hire closed in the toast', () => {
    expect(othersClosedText(0)).toBe('');
    expect(othersClosedText(1)).toBe(' Se cerró su otra postulación.');
    expect(othersClosedText(2)).toBe(' Se cerraron sus otras 2 postulaciones.');
  });
});

describe('HireDialog (PLAN D148, D150)', () => {
  function render(data: HireData) {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [HireDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(HireDialog);
    fixture.detectChanges();
    return { fixture, close, submit: (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')! };
  }

  it('starts with no date and does not close until one is chosen', () => {
    const { fixture, close, submit } = render({ name: 'Diana', body: '', others: [], capturedAt: '2027-01-04' });
    expect(fixture.componentInstance.form.controls.hiredAt.value).toBe('');
    submit.click();
    expect(close).not.toHaveBeenCalled();
    fixture.componentInstance.form.controls.hiredAt.setValue('2027-01-03');
    submit.click();
    expect(close).not.toHaveBeenCalled();
    fixture.componentInstance.form.controls.hiredAt.setValue('2027-01-11');
    submit.click();
    expect(close).toHaveBeenCalledWith({ hiredAt: '2027-01-11', closeOthers: false });
  });

  it('offers to close the other applications, never by default', () => {
    const { fixture, close, submit } = render({ name: 'Diana', body: '', others: [app({})] });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('También está en proceso en:');
    expect(fixture.componentInstance.form.controls.closeOthers.value).toBe(false);
    fixture.componentInstance.form.controls.hiredAt.setValue('2027-01-11');
    fixture.componentInstance.form.controls.closeOthers.setValue(true);
    submit.click();
    expect(close).toHaveBeenCalledWith({ hiredAt: '2027-01-11', closeOthers: true });
  });

  it('reads the chosen day back in words', () => {
    expect(dateInWords('2027-01-11')).toBe('lunes, 11 de enero de 2027');
    expect(dateInWords('')).toBe('');
  });
});
