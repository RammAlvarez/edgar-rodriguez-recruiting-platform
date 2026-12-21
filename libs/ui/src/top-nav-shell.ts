import { DOCUMENT, NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, type Type } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { MatToolbar } from '@angular/material/toolbar';
import { MatTooltip } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BrandLogo } from './brand-logo';
import { API_CLIENT } from './api';
import { RefreshButton } from './refresh-button';
import { refreshOnFocus } from './refresh-on-focus';
import { Session } from './session';
import { ThemePicker } from './theme';

export interface TopNavItem {
  readonly path: string;
  readonly label: string;
  /** Material Symbols name, for the account menu's links. */
  readonly icon?: string;
}

/** Mobile-first shell of the candidates and clients apps: a toolbar and 2–3 top tabs (prototype "simple top navigation"). */
@Component({
  selector: 'ui-top-nav-shell',
  imports: [NgComponentOutlet, BrandLogo, RouterOutlet, RouterLink, RouterLinkActive, MatToolbar, MatTabNav, MatTabLink, MatTabNavPanel, MatIconButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger, MatTooltip, RefreshButton, ThemePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 100%; }
    .toolbar { gap: 4px; background: var(--mat-sys-surface); }
    .brand { width: 56px; height: 29px; margin-right: 8px; }
    .title { flex: 1; font: var(--mat-sys-title-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    nav { background: var(--mat-sys-surface); border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .user { padding: 12px 16px; font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); max-width: 248px; }
    .user .email { font: var(--mat-sys-body-small); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .theme { display: flex; flex-direction: column; gap: 8px; padding: 8px 16px 12px; font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); }
    main { flex: 1; }
    /* Phones: three tabs share the width instead of scrolling the last one out of view («Mi p…», demo run 2026-11-25). */
    @media (max-width: 599px) {
      a[mat-tab-link] { flex: 1 1 0; min-width: 0; padding: 0 8px; }
    }
  `,
  template: `
    <mat-toolbar class="toolbar">
      <ui-brand-logo class="brand" variant="mark" />
      <span class="title">{{ title() }}</span>
      @if (refreshButton() !== false) {
        <ui-refresh-button />
      }
      <button matIconButton type="button" [matMenuTriggerFor]="menu" aria-label="Cuenta" matTooltip="Cuenta">
        <mat-icon fontSet="material-symbols-outlined">account_circle</mat-icon>
      </button>
      <mat-menu #menu="matMenu" xPosition="before">
        <!-- Audit C-8: who is signed in (name and email), and a theme picker that fits at 375 px. -->
        <div class="user">
          {{ session.me()?.displayName }}
          <div class="email">{{ session.me()?.email }}</div>
        </div>
        <div class="theme" (click)="$event.stopPropagation()" (keydown)="$event.stopPropagation()" tabindex="-1">
          Tema
          <ui-theme-picker [compact]="true" />
        </div>
        @if (extra(); as component) {
          <ng-container *ngComponentOutlet="component" />
        }
        @for (link of menuLinks(); track link.path) {
          <a mat-menu-item [routerLink]="link.path">
            <mat-icon fontSet="material-symbols-outlined">{{ link.icon ?? 'link' }}</mat-icon>
            <span>{{ link.label }}</span>
          </a>
        }
        <button mat-menu-item type="button" (click)="signOut()">
          <mat-icon fontSet="material-symbols-outlined">logout</mat-icon>
          <span>Cerrar sesión</span>
        </button>
      </mat-menu>
    </mat-toolbar>
    <nav mat-tab-nav-bar [tabPanel]="panel">
      @for (item of items(); track item.path) {
        <a mat-tab-link [routerLink]="item.path" routerLinkActive #rla="routerLinkActive" [active]="rla.isActive">{{ item.label }}</a>
      }
    </nav>
    <mat-tab-nav-panel #panel>
      <main><router-outlet /></main>
    </mat-tab-nav-panel>
  `,
})
export class TopNavShell {
  readonly session = inject(Session);
  private readonly router = inject(Router);

  constructor() {
    // Audit E-14: back to the front, the data is fetched again (no realtime, D39).
    const api = inject(API_CLIENT);
    const stop = refreshOnFocus(inject(DOCUMENT), () => api.cache.refreshAll());
    inject(DestroyRef).onDestroy(stop);
  }

  readonly title = input.required<string>();
  readonly items = input.required<readonly TopNavItem[]>();
  /** Route data `refreshButton: false` hides «Actualizar»: the data is fetched again on coming back to the front anyway. */
  readonly refreshButton = input<boolean>();
  /** Extra entries of the account menu (route data `menuLinks`), e.g. «Aviso de privacidad» (PLAN D130). */
  readonly menuLinks = input<readonly TopNavItem[]>([]);
  /** A component for the account menu, loaded lazily (route data `menuExtra`), e.g. «Recibir resumen diario» (PLAN D146). */
  readonly menuExtra = input<(() => Promise<Type<unknown>>) | null>(null);
  readonly extra = signal<Type<unknown> | null>(null);

  private readonly loadExtra = effect(() => {
    const load = this.menuExtra();
    if (load) void load().then((c) => this.extra.set(c));
  });

  async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/entrar');
  }
}
