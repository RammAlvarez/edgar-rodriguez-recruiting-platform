import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { ApiError, apiMessage } from '@platform/api-client';
import { MarkdownView } from '@platform/ui/markdown';
import { versionLine } from '@platform/ui/privacy-notice';
import { Session } from '@platform/ui/session';
import { CandidatePortal, type PrivacyStatusDto } from '../data/portal';
import { CONSENT, privacyTitle } from './consents';

/**
 * The aviso de privacidad before the app (PLAN D128, D129): the current version's text, the required acceptance and the two
 * optional consents (transfer to the vacante's company, bolsa de talento). A new version asks again with the previous
 * choices of the optional ones pre-ticked.
 */
@Component({
  selector: 'app-privacy-page',
  imports: [MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatCardActions, MatCheckbox, MatButton, MatProgressBar, MarkdownView, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="privacy">
      <mat-card appearance="outlined">
        @if (status(); as s) {
          <mat-card-header>
            <mat-card-title>{{ title(s) }}</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <p>
              Hola {{ session.me()?.displayName }}.
              @if (title(s) === 'Aviso de privacidad') {
                Antes de continuar, lee cómo usamos tus datos.
              } @else {
                Cambiamos el aviso; léelo y acéptalo de nuevo para continuar.
              }
            </p>
            <div class="body" tabindex="0" aria-label="Texto del aviso de privacidad">
              <ui-markdown [text]="s.current.body" />
            </div>
            <p class="muted">{{ line(s.current) }} · <a routerLink="/aviso-de-privacidad">Abrir en otra página</a></p>
            <div class="consents">
              <mat-checkbox [checked]="dataUse()" (change)="dataUse.set($event.checked)">{{ labels.dataUse }}</mat-checkbox>
              <mat-checkbox [checked]="clientTransfer()" (change)="clientTransfer.set($event.checked)">{{ labels.clientTransfer }}</mat-checkbox>
              <mat-checkbox [checked]="talentPool()" (change)="talentPool.set($event.checked)">{{ labels.talentPool }}</mat-checkbox>
            </div>
            <p class="muted">Las dos últimas son opcionales: puedes cambiarlas cuando quieras en «Mi perfil».</p>
            @if (error()) {
              <p class="form-alert" role="alert">{{ error() }}</p>
            }
          </mat-card-content>
          <mat-card-actions align="end">
            <button matButton type="button" (click)="signOut()">Salir</button>
            <button matButton="filled" type="button" [disabled]="!dataUse() || busy()" (click)="accept(s)">Continuar</button>
          </mat-card-actions>
        } @else {
          @if (error()) {
            <mat-card-content><p class="form-alert" role="alert">{{ error() }}</p></mat-card-content>
          } @else {
            <mat-progress-bar mode="indeterminate" />
          }
        }
      </mat-card>
    </main>
  `,
  styles: `
    .privacy {
      display: grid;
      place-items: start center;
      min-height: 100%;
      padding: 16px;
      box-sizing: border-box;
      background: var(--mat-sys-surface-container-low);
    }
    mat-card {
      width: min(720px, 100%);
    }
    .body {
      max-height: 50vh;
      overflow-y: auto;
      padding: 12px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 8px;
      background: var(--mat-sys-surface);
    }
    .consents {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class PrivacyPage implements OnInit {
  readonly session = inject(Session);
  private readonly portal = inject(CandidatePortal);
  private readonly router = inject(Router);
  readonly labels = CONSENT;
  readonly title = privacyTitle;
  readonly line = versionLine;
  readonly status = signal<PrivacyStatusDto | null>(null);
  readonly dataUse = signal(false);
  readonly clientTransfer = signal(false);
  readonly talentPool = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load(true);
  }

  private async load(preTick: boolean): Promise<void> {
    try {
      const s = await this.portal.privacyStatus();
      this.status.set(s);
      // Consent once given is offered again ticked; never given stays off (the optional ones default to off).
      if (preTick) {
        this.clientTransfer.set(s.clientTransfer);
        this.talentPool.set(s.talentPool);
      }
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo cargar el aviso de privacidad. Inténtalo de nuevo.'));
    }
  }

  async accept(s: PrivacyStatusDto): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.portal.acceptPrivacyNotice({
        version: s.current.version,
        dataUse: true,
        clientTransfer: this.clientTransfer(),
        talentPool: this.talentPool(),
      });
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo guardar. Inténtalo de nuevo.'));
      // A version published meanwhile: show it; the required box must be ticked again for the new text.
      if (e instanceof ApiError && e.status === 409) {
        this.dataUse.set(false);
        await this.load(false);
      }
    } finally {
      this.busy.set(false);
    }
  }

  async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/entrar');
  }
}
