import type { ComponentType } from '@angular/cdk/portal';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { merge } from 'rxjs';
import { filter } from 'rxjs/operators';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  type MatDialog,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  type MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { OPEN_PANELS, type OpenPanel } from './panel-guard';

/**
 * The prototype's side panel (create and edit share it, ARCHITECTURE §9.12): a dialog docked to the right edge, full
 * height, 480px wide unless the caller says otherwise (full width on phones). Focus trap, Esc and the scrim come from MatDialog; closing through them
 * asks first when the panel's `form` has unsaved edits.
 */
export function openSidePanel<C, D, R = unknown>(dialog: MatDialog, component: ComponentType<C>, data: D, width = '480px'): MatDialogRef<C, R> {
  const ref = dialog.open<C, D, R>(component, {
    data,
    position: { right: '0', top: '0' },
    height: '100dvh',
    width: `min(${width}, 100vw)`,
    maxWidth: '100vw',
    maxHeight: '100dvh',
    panelClass: 'ui-side-panel',
    autoFocus: 'first-tabbable',
    disableClose: true,
    // Back is the route guard's (`sidePanelGuard`, PLAN D137): it closes the panel and keeps the page.
    closeOnNavigation: false,
  });
  let asking = false;
  const requestClose = async (): Promise<boolean> => {
    if (asking) return false;
    const form = (ref.componentInstance as { form?: { dirty?: boolean } } | null)?.form;
    if (form?.dirty) {
      asking = true;
      const discard = await confirm(
        dialog,
        {
          title: '¿Descartar los cambios?',
          body: 'Lo que capturaste no se ha guardado y se perderá.',
          confirm: 'Descartar',
          destructive: true,
        },
        // Asked during a cancelled Back: the router puts the URL back, which must not close this question.
        { closeOnNavigation: false },
      );
      asking = false;
      if (!discard) return false;
    }
    ref.close();
    return true;
  };
  const entry: OpenPanel = { requestClose };
  OPEN_PANELS.push(entry);
  CLOSERS.set(ref, requestClose);
  ref.afterClosed().subscribe(() => {
    const i = OPEN_PANELS.indexOf(entry);
    if (i >= 0) OPEN_PANELS.splice(i, 1);
  });
  merge(ref.backdropClick(), ref.keydownEvents().pipe(filter((e) => e.key === 'Escape'))).subscribe(() => void requestClose());
  return ref;
}

const CLOSERS = new WeakMap<object, () => Promise<boolean>>();

/**
 * A panel's own «Cancelar» (UX inspection R9): asks before discarding unsaved edits, like Esc and the scrim. A dialog not opened
 * with {@link openSidePanel} just closes.
 */
export function cancelPanel(ref: MatDialogRef<unknown, unknown>): Promise<boolean> {
  const close = CLOSERS.get(ref);
  if (close) return close();
  ref.close();
  return Promise.resolve(true);
}

export interface ConfirmData {
  readonly title: string;
  readonly body: string;
  readonly confirm: string;
  readonly destructive?: boolean;
}

/** Question title + consequence body; dismissive action first, confirming last, named for the action (design system). */
@Component({
  selector: 'ui-confirm-dialog',
  imports: [MatDialogTitle, MatDialogContent, MatDialogActions, MatDialogClose, MatButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.body }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [mat-dialog-close]="false">Cancelar</button>
      <button matButton="filled" type="button" [class.destructive]="data.destructive" [mat-dialog-close]="true">
        {{ data.confirm }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialog {
  readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
}

export function confirm(dialog: MatDialog, data: ConfirmData, options?: { closeOnNavigation?: boolean }): Promise<boolean> {
  return new Promise((resolve) =>
    dialog
      .open<ConfirmDialog, ConfirmData, boolean>(ConfirmDialog, { data, width: 'min(420px, 100vw)', ...options })
      .afterClosed()
      .subscribe((r) => resolve(r === true)),
  );
}
