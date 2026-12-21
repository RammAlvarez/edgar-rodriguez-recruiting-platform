import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { MatBadge } from '@angular/material/badge';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { addDaysToKey, formatDateKey, formatTimestamp, todayKey } from '@platform/shared';
import { API_CLIENT } from '@platform/ui/api';
import type { NotificationDto } from '../data/api-types';
import { NotificationsRepository } from '../data/notifications-repository';
import { CoverMode } from './cover-mode';

const ICON = {
  document_expiring: 'event_busy',
  document_uploaded: 'upload_file',
  opening_idle: 'hourglass_bottom',
  attendance_missing: 'person_off',
  period_in_review: 'rule',
  user_invited: 'waving_hand',
  opening_assigned: 'assignment_ind',
  client_comment: 'forum',
  opening_status_changed: 'sync_alt',
  work_reassigned: 'swap_horiz',
  profile_completed: 'how_to_reg',
  unanswered_comments: 'mark_chat_unread',
  client_response: 'thumbs_up_down',
  hired_elsewhere: 'work_history',
  start_to_confirm: 'how_to_reg',
} as const;

export interface NotificationDay {
  readonly label: string;
  readonly items: readonly NotificationDto[];
}

/** PLAN D141 (audit R-18): the items under «Hoy», «Ayer» or their date (Monterrey), newest first as the API sends them. */
export function groupByDay(items: readonly NotificationDto[], now = new Date()): NotificationDay[] {
  const today = todayKey(now);
  const yesterday = addDaysToKey(today, -1);
  const days: { label: string; items: NotificationDto[] }[] = [];
  for (const n of items) {
    const key = todayKey(new Date(n.createdAt));
    const label = key === today ? 'Hoy' : key === yesterday ? 'Ayer' : formatDateKey(key);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(n);
    else days.push({ label, items: [n] });
  }
  return days;
}

/**
 * PLAN D141 (audit R-4): what to refetch when a bell item is opened, so the screen it lands on is never stale (the same
 * screen already open, or one kept by the router, would show the old checklist).
 */
export const REFRESH_TAGS = ['candidates', 'people', 'documents', 'openings'] as const;

/** How long the list waits before asking again (the API also invalidates it after each change of the user's own). */
const REFRESH_MS = 60_000;

/**
 * The bell (SPEC §3.5, PLAN D88): the unread count, the latest items — opening one goes to its screen and marks it read — and
 * «Marcar todas como leídas». The daily email digest carries the same items. PLAN D141: grouped by day, unread in bold with a
 * dot; an item opens its tab (`?tab=…`) and refetches what it shows; in «Ver como reclutador» the covered recruiter's items,
 * read only.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [
    MatBadge,
    MatButton,
    MatIconButton,
    MatDivider,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      matIconButton
      type="button"
      [matMenuTriggerFor]="menu"
      (menuOpened)="list.reload()"
      aria-label="Avisos"
      matTooltip="Avisos"
    >
      <mat-icon
        fontSet="material-symbols-outlined"
        [matBadge]="unread() || null"
        matBadgeSize="small"
        matBadgeColor="warn"
        [attr.aria-label]="unread() ? unread() + ' sin leer' : null"
        >notifications</mat-icon
      >
    </button>
    <mat-menu #menu="matMenu" xPosition="before" class="bell-menu">
      <div class="head">
        <strong>{{ covering() ? 'Avisos de ' + covering()!.name : 'Avisos' }}</strong>
        @if (covering()) {
          <!-- PLAN D141: the covered recruiter's bell, read only (she still sees them as new when she is back). -->
          <span class="read-only">Solo lectura</span>
        } @else if (unread()) {
          <button matButton type="button" (click)="$event.stopPropagation(); readAll()">
            Marcar todas como leídas
          </button>
        }
      </div>
      <mat-divider />
      @for (day of days(); track day.label) {
        <div class="day" role="presentation">{{ day.label }}</div>
        @for (n of day.items; track n.id) {
          <button mat-menu-item type="button" class="item" [class.unread]="!n.read" (click)="open(n)"
                  [attr.aria-label]="(n.read ? '' : 'Sin leer: ') + n.title">
            <mat-icon fontSet="material-symbols-outlined">{{ icon[n.kind!] }}</mat-icon>
            <span class="text">
              <span class="title">{{ n.title }}</span>
              @if (n.body) {
                <span class="body">{{ n.body }}</span>
              }
              <span class="when">{{ when(n.createdAt) }}</span>
            </span>
            @if (!n.read) {
              <span class="dot" aria-hidden="true"></span>
            }
          </button>
        }
      } @empty {
        <p class="empty">Sin avisos.</p>
      }
    </mat-menu>
  `,
  styles: `
    :host {
      display: contents;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 16px;
    }
    .item {
      height: auto;
      min-height: 64px;
      line-height: normal;
      padding-top: 8px;
      padding-bottom: 8px;
      white-space: normal;
      color: var(--mat-sys-on-surface-variant);
      &.unread {
        color: var(--mat-sys-on-surface);
        background: color-mix(in srgb, var(--mat-sys-primary) 6%, transparent);
        .title {
          font-weight: 700;
        }
      }
    }
    .dot {
      flex: none;
      width: 8px;
      height: 8px;
      margin-left: 8px;
      border-radius: 50%;
      background: var(--mat-sys-primary);
    }
    .day {
      padding: 8px 16px 4px;
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    .read-only {
      font: var(--mat-sys-label-medium);
      color: var(--mat-sys-on-surface-variant);
    }
    .text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .body,
    .when {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
    .empty {
      padding: 16px;
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class NotificationBell {
  private readonly repo = inject(NotificationsRepository);
  private readonly router = inject(Router);
  private readonly api = inject(API_CLIENT);
  readonly covering = inject(CoverMode).active;
  readonly icon = ICON;
  readonly list = this.repo.list();
  readonly days = computed(() => groupByDay(this.list.value()?.items ?? []));

  constructor() {
    const timer = setInterval(() => this.list.reload(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  unread(): number {
    return Number(this.list.value()?.unread ?? 0);
  }

  /** The tables' 24-hour «19/12/2026 14:27» (UX inspection X7): one date-time format everywhere. */
  when(at: string | Date): string {
    return formatTimestamp(new Date(at));
  }

  async open(n: NotificationDto): Promise<void> {
    // Marking it read is best effort: a failure must not stop the user from reaching what the notification links to.
    if (!n.read && !this.covering()) await this.repo.read(n.id).catch(() => undefined);
    if (n.link) await this.router.navigateByUrl(n.link);
    this.api.cache.invalidate(REFRESH_TAGS);
  }

  async readAll(): Promise<void> {
    await this.repo.readAll();
  }
}
