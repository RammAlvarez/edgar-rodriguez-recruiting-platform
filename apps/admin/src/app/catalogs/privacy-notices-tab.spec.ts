import { describe, expect, it } from 'vitest';
import { hasPlaceholders } from '@platform/ui';
import { MAX_BODY, currentOf, publishConfirmation, publishedBy, publishedSeed, reseedDraft } from './privacy-notices-tab';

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

  it('follows the version just published from the editor, and then a version someone else publishes (review round 2)', () => {
    const v1 = { key: 'candidate:1', body: 'Texto 1' };
    // Published «Texto mío» as version 2: whether the refetch or the publish answer comes first, version 2 becomes the seed.
    expect(reseedDraft(v1, 'Texto mío', { key: 'candidate:2', body: 'Texto mío' })).toBe('Texto mío');
    const seeded = publishedSeed('candidate', '2', 'Texto mío');
    expect(reseedDraft(seeded, 'Texto mío', { key: 'candidate:2', body: 'Texto mío' })).toBeNull();
    // Then someone else publishes version 3: the unedited draft follows it.
    expect(reseedDraft(seeded, 'Texto mío', { key: 'candidate:3', body: 'Texto 3' })).toBe('Texto 3');
    // Edited since publishing: the edits stay.
    expect(reseedDraft(seeded, 'Texto mío, otra vez', { key: 'candidate:3', body: 'Texto 3' })).toBeNull();
  });

  it('ignores versions of the other audience while the list reloads (its text never fills the editor)', () => {
    const v = (audience: 'candidate' | 'client', id: string) =>
      ({ id, audience, version: 1, publishedAt: new Date(), publishedByName: null, body: id }) as const;
    expect(currentOf([v('candidate', 'c1')], 'client')).toBeNull();
    expect(currentOf([v('client', 'k1')], 'client')?.id).toBe('k1');
    expect(currentOf(undefined, 'client')).toBeNull();
  });
});
