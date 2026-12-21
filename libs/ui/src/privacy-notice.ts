import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { apiMessage } from '@platform/api-client';
import { formatTimestamp, type components } from '@platform/shared';
import { API_CLIENT } from './api';
import { BrandLogo } from './brand-logo';
import { MarkdownView } from './markdown';

export type PrivacyNoticeDto = components['schemas']['PrivacyNoticeDto'];
export type PrivacyStatusDto = components['schemas']['PrivacyStatusDto'];
export type PrivacyAudience = NonNullable<components['schemas']['PrivacyAudience']>;

/** «Versión 2 · publicada el 20/12/2026» (the date part of the timestamp, America/Monterrey). */
export function versionLine(n: Pick<PrivacyNoticeDto, 'version' | 'publishedAt'>): string {
  return `Versión ${n.version} · publicada el ${formatTimestamp(n.publishedAt).split(' ')[0]}`;
}

/**
 * The public «Aviso de privacidad» of the candidates and clients apps (`/aviso-de-privacidad`, PLAN D130): the current
 * version, readable without signing in (LFPDPPP art. 15–16) and from the account menu. `audience` comes from the route data.
 */
@Component({
  selector: 'ui-privacy-notice-page',
  imports: [BrandLogo, MarkdownView, MatButton, MatProgressBar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="notice">
      <header>
        <ui-brand-logo class="brand" variant="mark" />
        <a matButton routerLink="/">Volver</a>
      </header>
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
      @if (error()) {
        <p class="form-alert" role="alert">{{ error() }}</p>
      }
      @if (notice(); as n) {
        <article>
          <p class="muted">{{ line(n) }}</p>
          <ui-markdown [text]="n.body" />
        </article>
      }
    </main>
  `,
  styles: `
    .notice {
      max-width: 760px;
      margin: 0 auto;
      padding: 16px;
      box-sizing: border-box;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }
    .brand {
      width: 56px;
      height: 29px;
    }
  `,
})
export class PrivacyNoticePage implements OnInit {
  private readonly api = inject(API_CLIENT);
  readonly audience = input<PrivacyAudience>('candidate');
  readonly notice = signal<PrivacyNoticeDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly line = versionLine;

  async ngOnInit(): Promise<void> {
    try {
      this.notice.set(await this.api.getPublic<PrivacyNoticeDto>(`/v1/privacy-notices/${this.audience()}/current`));
    } catch (e) {
      this.error.set(apiMessage(e, 'No se pudo cargar el aviso de privacidad. Inténtalo de nuevo.'));
    } finally {
      this.loading.set(false);
    }
  }
}
