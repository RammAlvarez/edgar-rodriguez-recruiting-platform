import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { describe, expect, it, vi } from 'vitest';
import { endOfYear, initialReason, PromptDialog, type PromptData, ReasonDialog, type ReasonData } from './prompt-dialog';

function render(data: PromptData) {
  const close = vi.fn();
  TestBed.configureTestingModule({
    imports: [PromptDialog],
    providers: [
      { provide: MAT_DIALOG_DATA, useValue: data },
      { provide: MatDialogRef, useValue: { close } },
    ],
  });
  const fixture = TestBed.createComponent(PromptDialog);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const submit = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  return { fixture, close, submit };
}

// HAPPY run (D-017): the form had (ngSubmit) but no form directive, so «Marcar como contratado» reloaded the page.
describe('PromptDialog', () => {
  it('submits through Angular and closes with the fecha de ingreso', () => {
    const { close, submit } = render({ title: 'Contratar', label: 'Fecha de ingreso', confirm: 'Marcar como contratado', kind: 'date', initial: '2026-10-17' });
    const native = vi.fn((e: Event) => expect(e.defaultPrevented).toBe(true));
    submit.form!.addEventListener('submit', native);
    submit.click();
    expect(native).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith('2026-10-17');
  });

  it('keeps the dialog open while the motivo is empty', () => {
    const { close, submit } = render({ title: 'No apto', label: 'Motivo', confirm: 'Marcar como no apto', kind: 'text' });
    submit.click();
    expect(close).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and says why when the motivo passes 500 characters (D-025)', () => {
    const { fixture, close, submit } = render({ title: 'Pausar', label: 'Motivo', confirm: 'Pausar', kind: 'text' });
    fixture.componentInstance.value.setValue('m'.repeat(501));
    submit.click();
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-error')?.textContent).toContain('Admite hasta 500 caracteres.');
  });
});

describe('ReasonDialog (PLAN D147)', () => {
  const reasons = [
    { id: 'a', nameEs: 'No responde', isOther: false },
    { id: 'b', nameEs: 'No se presentó a la entrevista', isOther: false },
    { id: 'o', nameEs: 'Otro', isOther: true },
  ];

  it('preselects the motivo named, else «Otro» with the text', () => {
    expect(initialReason(reasons, 'No se presentó a la entrevista.')).toEqual({ id: 'b', text: '' });
    expect(initialReason(reasons, 'Se mudó')).toEqual({ id: 'o', text: 'Se mudó' });
    expect(initialReason(reasons, undefined)).toEqual({ id: null, text: '' });
  });

  function renderReason(data: ReasonData) {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [ReasonDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ReasonDialog);
    fixture.detectChanges();
    return { fixture, close, submit: (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')! };
  }

  it('closes with the motivo chosen and no text', () => {
    const { close, submit } = renderReason({ title: 'Descartado', confirm: 'Marcar', reasons, initial: 'No responde' });
    submit.click();
    expect(close).toHaveBeenCalledWith({ reasonId: 'a', reason: null, note: null });
  });

  it('asks for the text with «Otro»', () => {
    const { fixture, close, submit } = renderReason({ title: 'Descartado', confirm: 'Marcar', reasons });
    fixture.componentInstance.form.controls.reasonId.setValue('o');
    fixture.detectChanges();
    submit.click();
    expect(close).not.toHaveBeenCalled();
    fixture.componentInstance.form.controls.text.setValue('  Se mudó de ciudad ');
    submit.click();
    expect(close).toHaveBeenCalledWith({ reasonId: 'o', reason: 'Se mudó de ciudad', note: null });
  });

  it('does not close without a motivo', () => {
    const { close, submit } = renderReason({ title: 'No apto', confirm: 'Marcar', reasons });
    submit.click();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('endOfYear (UX inspection R21)', () => {
  it('turns a printed year into its last day', () => {
    expect(endOfYear('2031')).toBe('2031-12-31');
    expect(endOfYear(' 2029 ')).toBe('2029-12-31');
    expect(endOfYear('31')).toBeNull();
    expect(endOfYear('20311')).toBeNull();
  });
});
