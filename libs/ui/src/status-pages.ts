import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { safeReturnUrl } from './guards';
import { Session } from './session';

/** Shown when the provider signed the user in but the API has no active users row for them (403 from /v1/me). */
@Component({
  selector: 'ui-no-access-page',
  imports: [MatButton, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page empty-state">
      <mat-icon fontSet="material-symbols-outlined">lock_person</mat-icon>
      <h1>Sin acceso</h1>
      <p>{{ message() }}</p>
      <button matButton="outlined" type="button" (click)="signOut()">Cerrar sesión</button>
    </main>
  `,
})
export class NoAccessPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly message = computed(() => {
    const s = this.session.state();
    return s.status === 'denied' ? s.message : 'Tu cuenta no tiene acceso a esta aplicación.';
  });

  /** Back to «Entrar» (every app has it) to try another email; staying here showed «Sin acceso» again (D-010). */
  async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigate(['/entrar']);
  }
}

/** Placeholder for a screen that a later slice of docs/PLAN.md delivers. */
@Component({
  selector: 'ui-coming-soon-page',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header class="page-header"><h1>{{ title() }}</h1></header>
      <div class="empty-state">
        <mat-icon fontSet="material-symbols-outlined">{{ icon() }}</mat-icon>
        <p>Esta sección todavía no está disponible. Aparecerá aquí en una próxima entrega.</p>
      </div>
    </div>
  `,
})
export class ComingSoonPage {
  readonly title = input.required<string>();
  readonly icon = input('construction');
}

/** While the session waits out a 429 on `/v1/me` (PLAN D92), the guards hold every route: say why instead of a blank page. */
@Component({
  selector: 'ui-session-wait',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message(); as text) {
      <main class="page empty-state" role="status">
        <mat-icon fontSet="material-symbols-outlined">hourglass_top</mat-icon>
        <p>{{ text }}</p>
      </main>
    }
  `,
})
export class SessionWait {
  private readonly session = inject(Session);
  readonly message = computed(() => {
    const s = this.session.state();
    return s.status === 'loading' ? (s.message ?? null) : null;
  });
}

/**
 * A guard could not read what it needed (no connection, a server error): say so and offer «Reintentar», which goes back to
 * the page that was asked for (`?volver=`, review round 1).
 */
@Component({
  selector: 'ui-retry-page',
  imports: [MatButton, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page empty-state" role="alert">
      <mat-icon fontSet="material-symbols-outlined">cloud_off</mat-icon>
      <h1>No pudimos cargar la página</h1>
      <p>Revisa tu conexión a internet o inténtalo de nuevo en unos minutos.</p>
      <button matButton="filled" type="button" (click)="retry()">Reintentar</button>
    </main>
  `,
})
export class RetryPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  retry(): void {
    void this.router.navigateByUrl(safeReturnUrl(this.route.snapshot.queryParamMap.get('volver')));
  }
}
