import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { CandidatePortal } from '../data/portal';
import { CONSENT, type ConsentChoice, mayReseedConsents } from './consents';

/**
 * «Mis autorizaciones» in «Mi perfil» (PLAN D129): the two optional consents of the aviso de privacidad, changeable at any
 * time. Saving records a new acceptance of the current version; withdrawing the transfer hides the name from the company again.
 */
@Component({
  selector: 'app-consents-card',
  imports: [MatCheckbox, MatButton, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (privacy.value(); as s) {
      <section class="consents" aria-labelledby="consents-title">
        <h3 class="section-title" id="consents-title">Mis autorizaciones</h3>
        <p class="muted">
          Aceptaste el <a routerLink="/aviso-de-privacidad">aviso de privacidad</a> (versión {{ s.acceptedVersion }}). Estas dos son
          opcionales y puedes cambiarlas cuando quieras.
        </p>
        <mat-checkbox [checked]="clientTransfer()" (change)="clientTransfer.set($event.checked)">{{ labels.clientTransfer }}</mat-checkbox>
        <mat-checkbox [checked]="talentPool()" (change)="talentPool.set($event.checked)">{{ labels.talentPool }}</mat-checkbox>
        <div class="actions">
          <button matButton="outlined" type="button" [disabled]="busy() || !changed()" (click)="save(s.current.version)">Guardar autorizaciones</button>
        </div>
      </section>
    }
  `,
  styles: `
    .consents {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 24px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class ConsentsCard {
  private readonly portal = inject(CandidatePortal);
  private readonly snack = inject(MatSnackBar);
  readonly privacy = this.portal.privacy();
  readonly labels = CONSENT;
  readonly clientTransfer = signal(false);
  readonly talentPool = signal(false);
  readonly busy = signal(false);

  /** The consents as last read from the API into the checkboxes. */
  private seeded: ConsentChoice | null = null;

  constructor() {
    // A refetch (the app refreshes itself, D139) fills the checkboxes only while they hold no unsaved change (review round 1).
    effect(() => {
      const s = this.privacy.value();
      if (!s) return;
      untracked(() => {
        const local = { clientTransfer: this.clientTransfer(), talentPool: this.talentPool() };
        const server = { clientTransfer: s.clientTransfer, talentPool: s.talentPool };
        if (!mayReseedConsents(this.seeded, local, server)) return;
        this.clientTransfer.set(server.clientTransfer);
        this.talentPool.set(server.talentPool);
        this.seeded = server;
      });
    });
  }

  changed(): boolean {
    const s = this.privacy.value();
    return !!s && (s.clientTransfer !== this.clientTransfer() || s.talentPool !== this.talentPool());
  }

  async save(version: number | string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.portal.acceptPrivacyNotice({ version, dataUse: true, clientTransfer: this.clientTransfer(), talentPool: this.talentPool() });
      this.snack.open('Autorizaciones guardadas', undefined, { duration: 4000 });
    } catch (e) {
      this.snack.open(apiMessage(e, 'No se pudieron guardar tus autorizaciones.'), undefined, { duration: 6000 });
    } finally {
      this.busy.set(false);
    }
  }
}
