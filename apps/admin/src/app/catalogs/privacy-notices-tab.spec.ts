import { describe, expect, it } from 'vitest';
import { hasPlaceholders } from '@platform/ui';
import { MAX_BODY, publishConfirmation, publishedBy } from './privacy-notices-tab';

describe('Avisos de privacidad (PLAN D128)', () => {
  it('confirms a new version naming who must accept again', () => {
    expect(publishConfirmation('candidate', 2)).toEqual({
      title: '¿Publicar la versión 2?',
      body: 'Todos los candidatos tendrán que aceptarlo de nuevo al entrar.',
      confirm: 'Publicar',
    });
    expect(publishConfirmation('client', 5).body).toBe('Todos los clientes tendrán que aceptarlo de nuevo al entrar.');
  });

  it('names the installation for the seeded version and flags placeholders', () => {
    expect(publishedBy({ publishedByName: null })).toBe('Instalación');
    expect(publishedBy({ publishedByName: 'Edgar Rodríguez' })).toBe('Edgar Rodríguez');
    expect(hasPlaceholders('[RAZÓN SOCIAL], con domicilio en …')).toBe(true);
    expect(MAX_BODY).toBe(50_000);
  });
});
