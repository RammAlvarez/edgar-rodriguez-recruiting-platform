import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api-client';
import type { AuthProvider } from './auth';
import { ApiError, apiFieldMessage, apiMessage, toApiError } from './errors';
import { isoDateReviver } from './json';

const auth = (token: string | null = 'tok'): AuthProvider => ({
  onChange: () => () => undefined,
  getToken: async () => token,
  signOut: async () => undefined,
});

const respond = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

describe('ApiClient', () => {
  it('sends the bearer token and the cover-mode header', async () => {
    const fetch = vi.fn(async () => respond(200, { ok: true }));
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      auth: auth(),
      actingFor: () => 'rec-1',
      fetch,
    });
    await client.get('/v1/me');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/v1/me');
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer tok');
    expect(headers.get('X-Acting-For')).toBe('rec-1');
  });

  it('sends neither the token nor the cover-mode header to a public route (PLAN D130)', async () => {
    const fetch = vi.fn(async () => respond(200, { ok: true }));
    const getToken = vi.fn(async () => 'stale');
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      auth: { ...auth(), getToken },
      actingFor: () => 'rec-1',
      fetch,
    });
    await client.getPublic('/v1/privacy-notices/candidate/current');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/v1/privacy-notices/candidate/current');
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBeNull();
    expect(headers.get('X-Acting-For')).toBeNull();
    expect(getToken).not.toHaveBeenCalled();
  });

  it('revives timestamps but keeps business dates and decimals as strings', async () => {
    const fetch = vi.fn(async () =>
      respond(200, { at: '2026-10-16T07:43:57.123Z', day: '2026-09-17', amount: '1234.56' }),
    );
    const client = new ApiClient({ baseUrl: 'http://api.test', auth: auth(), fetch });
    const body = await client.get<{ at: Date; day: string; amount: string }>('/x');
    expect(body.at).toBeInstanceOf(Date);
    expect(body.day).toBe('2026-09-17');
    expect(body.amount).toBe('1234.56');
  });

  it('maps 400 to field errors and 403 to the server message', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        respond(400, {
          title: 'Revisa los campos marcados',
          errors: { email: ['Introduce un correo válido.'] },
        }),
      )
      .mockResolvedValueOnce(respond(403, { detail: 'No tienes permiso de «Usuarios».' }));
    const client = new ApiClient({ baseUrl: 'http://api.test', auth: auth(), fetch });

    const invalid = await client.post('/v1/users', {}).catch((e: unknown) => e);
    expect(invalid).toBeInstanceOf(ApiError);
    expect((invalid as ApiError).fieldError('email')).toBe('Introduce un correo válido.');
    // D-026: the message is the field's, not the generic title
    expect((invalid as ApiError).message).toBe('Introduce un correo válido.');

    const denied = await client.get('/v1/users').catch((e: unknown) => e);
    expect((denied as ApiError).status).toBe(403);
    expect((denied as ApiError).message).toBe('No tienes permiso de «Usuarios».');
  });

  it('re-fetches tagged queries from X-Invalidates, on errors too', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(respond(204, undefined, { 'X-Invalidates': 'users,me' }))
      .mockResolvedValueOnce(respond(409, { detail: 'Conflicto' }, { 'X-Invalidates': 'periods' }));
    const client = new ApiClient({ baseUrl: 'http://api.test', auth: auth(), fetch });
    const users = vi.fn();
    const periods = vi.fn();
    const other = vi.fn();
    client.cache.register(['users'], users);
    client.cache.register(['periods'], periods);
    client.cache.register(['clients'], other);

    await client.post('/v1/users', { email: 'a@b.mx' });
    await client.post('/v1/periods/close').catch(() => undefined);

    expect(users).toHaveBeenCalledTimes(1);
    expect(periods).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
  });

  it('reads a 429 as rate limited, with its Retry-After and a Spanish message even without a body', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        respond(
          429,
          { title: 'Demasiadas solicitudes', detail: 'Inténtalo de nuevo en 3 minutos.' },
          { 'Retry-After': '170' },
        ),
      )
      .mockResolvedValueOnce(new Response('', { status: 429 }));
    const client = new ApiClient({ baseUrl: 'http://api.test', auth: auth(), fetch });
    const first = (await client.get('/v1/me').catch((e: unknown) => e)) as ApiError;
    expect(first.isRateLimited).toBe(true);
    expect(first.retryAfterSeconds).toBe(170);
    expect(first.message).toBe('Inténtalo de nuevo en 3 minutos.');
    const bare = (await client.get('/v1/me').catch((e: unknown) => e)) as ApiError;
    expect(bare.retryAfterSeconds).toBeNull();
    expect(bare.message).toContain('demasiadas solicitudes');
  });

  it('tells the app when two-step verification is required, and only then', async () => {
    const mfa = {
      type: 'https://platform.local/problems/mfa',
      detail: 'Tu cuenta requiere verificación en dos pasos: actívala para continuar.',
    };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(respond(403, mfa))
      .mockResolvedValueOnce(
        respond(403, {
          type: 'https://platform.local/problems/forbidden',
          detail: 'No tienes permiso.',
        }),
      )
      .mockResolvedValueOnce(respond(403, { detail: 'Sin tipo.' }))
      .mockResolvedValueOnce(
        respond(403, { type: 'https://platform.local/problems/mfa-foo', detail: 'Parecido.' }),
      )
      .mockResolvedValueOnce(
        respond(401, { type: 'https://platform.local/problems/mfa', detail: 'Otro estado.' }),
      );
    const onMfaRequired = vi.fn();
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      auth: auth(),
      fetch,
      onMfaRequired,
    });

    const blocked = await client.get('/v1/users').catch((e: unknown) => e);
    expect(blocked).toMatchObject({ status: 403, isMfaRequired: true, message: mfa.detail });
    expect(onMfaRequired).toHaveBeenCalledTimes(1);

    for (let i = 0; i < 4; i++) await client.get('/v1/users').catch(() => undefined);
    expect(onMfaRequired).toHaveBeenCalledTimes(1);
  });

  it('turns a network failure into a Spanish ApiError', async () => {
    const client = new ApiClient({
      baseUrl: 'http://api.test',
      auth: auth(null),
      fetch: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });
    await expect(client.get('/v1/me')).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining('Sin conexión'),
    });
  });
});

describe('cache', () => {
  it('refreshAll re-fetches every registered query and unregister stops it', () => {
    const client = new ApiClient({ baseUrl: 'http://api.test', auth: auth() });
    const a = vi.fn();
    const unregister = client.cache.register(['a'], a);
    client.cache.refreshAll();
    unregister();
    client.cache.refreshAll();
    expect(a).toHaveBeenCalledTimes(1);
  });
});

describe('isoDateReviver', () => {
  it.each(['2026-10-16T07:43:57Z', '2026-10-16T01:43:57-06:00'])('revives %s', (v) =>
    expect(isoDateReviver('', v)).toBeInstanceOf(Date),
  );
  it.each(['2026-10-16', '2026-10-16T07:43', 'hola', '12.50'])('leaves %s alone', (v) =>
    expect(isoDateReviver('', v)).toBe(v),
  );
});

describe('apiMessage / apiFieldMessage', () => {
  const validation = new ApiError(400, 'Revisa los campos marcados', {
    email: ['Escribe un correo válido'],
    name: ['Obligatorio'],
  });

  it('answers with the API message for an ApiError and the fallback for anything else', () => {
    expect(apiMessage(new ApiError(409, 'Ya existe'), 'Falló')).toBe('Ya existe');
    expect(apiMessage(new Error('boom'), 'Falló')).toBe('Falló');
    expect(apiMessage(undefined, 'Falló')).toBe('Falló');
  });

  it('puts the first field issue ahead of the generic 400 message', () => {
    expect(apiFieldMessage(validation, 'Falló')).toBe('Escribe un correo válido');
    expect(apiMessage(validation, 'Falló')).toBe('Revisa los campos marcados');
  });

  it('falls back to the message when there are no field issues, and to the fallback for other errors', () => {
    expect(apiFieldMessage(new ApiError(409, 'Ya existe'), 'Falló')).toBe('Ya existe');
    expect(apiFieldMessage(new Error('boom'), 'Falló')).toBe('Falló');
  });
});

describe('toApiError without a problem body', () => {
  it.each([401, 404, 409, 500])(
    'answers %i with the generic message and the matching flags',
    async (status) => {
      const error = await toApiError(new Response('not json', { status }));
      expect(error.status).toBe(status);
      expect(error.message).toBe('No se pudo completar la operación. Inténtalo de nuevo.');
      expect(error.fieldErrors).toEqual({});
      expect(error.isUnauthorized).toBe(status === 401);
      expect(error.isForbidden).toBe(false);
      expect(error.isValidation).toBe(false);
      expect(error.isRateLimited).toBe(false);
      expect(error.isMfaRequired).toBe(false);
    },
  );

  it('keeps a 403 that is not the MFA problem apart from the MFA one', async () => {
    const plain = await toApiError(respond(403, { detail: 'No tienes permiso.' }));
    expect(plain.isForbidden).toBe(true);
    expect(plain.isMfaRequired).toBe(false);
  });

  it('tells a stale edit (PLAN D121) from any other 409', async () => {
    const stale = await toApiError(
      respond(409, {
        type: 'https://platform.local/problems/stale',
        detail: 'Alguien más cambió estos datos. Recarga para ver la versión actual.',
      }),
    );
    expect(stale.isStale).toBe(true);
    expect(stale.message).toBe(
      'Alguien más cambió estos datos. Recarga para ver la versión actual.',
    );
    expect(
      (await toApiError(respond(409, { detail: 'Ya existe una persona con esa CURP.' }))).isStale,
    ).toBe(false);
  });

  it('reads the first field issue of a 400 as its message and exposes fieldError()', async () => {
    const error = await toApiError(
      respond(400, { errors: { email: ['Correo inválido'], name: ['Obligatorio'] } }),
    );
    expect(error.message).toBe('Correo inválido');
    expect(error.fieldError('name')).toBe('Obligatorio');
    expect(error.fieldError('other')).toBeUndefined();
  });
});
