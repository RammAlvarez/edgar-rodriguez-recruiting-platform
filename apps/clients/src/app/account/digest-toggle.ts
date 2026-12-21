import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatSlideToggle, type MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { apiMessage } from '@platform/api-client';
import { ClientPortal } from '../data/portal';

/** What the toggle says after a change (PLAN D146). */
export function digestToast(on: boolean): string {
  return on
    ? 'Recibirás un correo al día cuando haya novedades en tus vacantes.'
    : 'Ya no recibirás el resumen diario. Las novedades siguen en tu portal.';
}

/** The toggle's position: the saved preference, and off (and disabled) until it has loaded (review round 1: never a false «on»). */
export function digestChecked(prefs: { dailyDigest: boolean } | null | undefined): boolean {
  return prefs?.dailyDigest ?? false;
}

/**
 * «Recibir resumen diario» in the account menu (audit §9 #14, PLAN D146): on by default; one email a day, only with news. Shown by
 * the shell's menu (route data `menuExtra`), loaded lazily.
 */
@Component({
  selector: 'app-digest-toggle',
  imports: [MatSlideToggle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="digest"
      (click)="$event.stopPropagation()"
      (keydown)="$event.stopPropagation()"
      tabindex="-1"
    >
      <mat-slide-toggle
        [checked]="checked(prefs.value())"
        [disabled]="!prefs.value() || busy()"
        (change)="set($event)"
      >
        Recibir resumen diario
      </mat-slide-toggle>
      <div class="hint">Un correo al día, solo cuando hay novedades.</div>
    </div>
  `,
  styles: `
    .digest {
      padding: 8px 16px 12px;
      max-width: 248px;
    }
    .hint {
      margin-top: 4px;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class DigestToggle {
  private readonly portal = inject(ClientPortal);
  private readonly snack = inject(MatSnackBar);
  readonly prefs = this.portal.preferences();
  readonly busy = signal(false);
  readonly checked = digestChecked;

  async set(e: MatSlideToggleChange): Promise<void> {
    this.busy.set(true);
    try {
      await this.portal.setDailyDigest(e.checked);
      this.snack.open(digestToast(e.checked), undefined, { duration: 4000 });
    } catch (err) {
      e.source.checked = !e.checked;
      this.snack.open(apiMessage(err, 'No se pudo guardar. Inténtalo de nuevo.'), undefined, {
        duration: 6000,
      });
    } finally {
      this.busy.set(false);
    }
  }
}
