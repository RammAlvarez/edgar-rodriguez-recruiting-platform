import { Injectable, signal } from '@angular/core';

/**
 * A message for the next screen (audit R-24, PLAN D137): a guard that sends the user elsewhere leaves «No tienes acceso a
 * esa sección.» here and the shell shows it as a toast. No Material: guards live in the initial bundle (D62).
 */
@Injectable({ providedIn: 'root' })
export class Flash {
  readonly message = signal<string | null>(null);

  show(text: string): void {
    this.message.set(text);
  }

  /** The pending message, once. */
  take(): string | null {
    const m = this.message();
    if (m) this.message.set(null);
    return m;
  }
}

export const NO_ACCESS = 'No tienes acceso a esa sección.';
