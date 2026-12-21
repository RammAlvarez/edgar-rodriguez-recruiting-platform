import { type EnvironmentProviders, inject, type Provider, provideAppInitializer } from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { ThemeService } from './theme';

/**
 * Design-system defaults for Angular Material: filled form fields (`appearance="fill"`, RASS readme "Forms"), the saved theme.
 * The select defaults are `providePlatformSelect` (`@platform/ui/select-config`), kept out of this initial-bundle file and
 * provided by the lazy components that use a null option.
 */
export function providePlatformMaterial(): (Provider | EnvironmentProviders)[] {
  return [{ provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'fill' } }, provideAppInitializer(() => void inject(ThemeService))];
}
