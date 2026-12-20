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
import { ClientPortal, type PrivacyStatusDto } from '../data/portal';

/** The one checkbox of the client's aviso (PLAN D128): their own data and the confidentiality commitment over candidates'. */
export const CLIENT_CONSENT =
  'He leído el aviso de privacidad y acepto el tratamiento de mis datos y el compromiso de confidencialidad sobre los datos de los candidatos.';

/** «Actualizamos…» when this user accepted an earlier version. */
export function clientPrivacyTitle(status: { accepted: boolean; acceptedVersion: unknown }): string {
  return !status.accepted && status.acceptedVersion != null ? 'Actualizamos nuestro aviso de privacidad' : 'Aviso de privacidad';
}

/** The aviso de privacidad before the Portal de clientes (PLAN D128). */
@Component({
  selector: 'app-client-privacy-page',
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
                Antes de continuar, lee cómo usamos tus datos y cómo debes cuidar los de los candidatos.
              } @else {
                Cambiamos el aviso; léelo y acéptalo de nuevo para continuar.
              }
            </p>
            <div class="body" tabindex="0" aria-label="Texto del aviso de privacidad">
              <ui-markdown [text]="s.current.body" />
            </div>
            <p class="muted">{{ line(s.current) }} · <a routerLink="/aviso-de-privacidad">Abrir en otra página</a></p>
            <mat-checkbox [checked]="agreed()" (change)="agreed.set($event.checked)">{{ label }}</mat-checkbox>
            @if (error()) {
              <p class="form-alert" role="alert">{{ error() }}</p>
            }
          </mat-card-content>
          <mat-card-actions align="end">
            <button matButton type="button" (click)="signOut()">Salir</button>
            <button matButton="filled" type="button" [disabled]="!agreed() || busy()" (click)="accept(s)">Continuar</button>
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
  `,
})
export class ClientPrivacyPage implements OnInit {
  readonly session = inject(Session);
  private readonly portal = inject(ClientPortal);
  private readonly router = inject(Router);
  readonly label = CLIENT_CONSENT;
  readonly title = clientPrivacyTitle;
  readonly line = versionLine;
  readonly status = signal<PrivacyStatusDto | null>(null);
  readonly agreed = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.status.set(await this.portal.privacyStatus());
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo cargar el aviso de privacidad. Inténtalo de nuevo.'));
    }
  }

  async accept(s: PrivacyStatusDto): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.portal.acceptPrivacyNotice(s.current.version);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo guardar. Inténtalo de nuevo.'));
      if (e instanceof ApiError && e.status === 409) {
        this.agreed.set(false);
        await this.load();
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
