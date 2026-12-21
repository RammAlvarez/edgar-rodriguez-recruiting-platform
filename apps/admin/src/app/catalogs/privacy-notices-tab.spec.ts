import { describe, expect, it } from 'vitest';
import { hasPlaceholders } from '@platform/ui';
import { MAX_BODY, publishConfirmation, publishedBy, reseedDraft } from './privacy-notices-tab';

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

  it('keeps the draft on a refetch and over edits in progress; starts over for another audience or a new version (review round 1)', () => {
    const v1 = { key: 'candidate:1', body: 'Texto 1' };
    expect(reseedDraft(null, '', v1)).toBe('Texto 1');
    // The same version read again (focus, invalidation): the edits stay.
    expect(reseedDraft(v1, 'Texto 1 editado', { ...v1 })).toBeNull();
    // Someone published version 2 while this one was being edited: the edits stay.
    expect(reseedDraft(v1, 'Texto 1 editado', { key: 'candidate:2', body: 'Texto 2' })).toBeNull();
    // Not edited: the editor follows the new version.
    expect(reseedDraft(v1, 'Texto 1', { key: 'candidate:2', body: 'Texto 2' })).toBe('Texto 2');
    // Another audience always starts from its own text.
    expect(reseedDraft(v1, 'Texto 1 editado', { key: 'client:7', body: 'Clientes' })).toBe('Clientes');
  });
});
