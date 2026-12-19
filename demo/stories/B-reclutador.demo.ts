/**
 * Sección B · Reclutador — el día a día (HU-R1 → R2 → A8/R3 → R4 → R5). Mónica works in her own window («reclutadora»);
 * the presenter's window is the Administrador. Snapshot «B» = after section A.
 */
import { as, firstLink, mails } from '../lib/api.mjs';
import { ANA, JUAN, LAURA, MONICA, OTRA_VACANTE, VACANTE } from './datos';
import {
  DEMO_PASSWORD, URLS, ahora, arrastrar, cerrarTodo, aviso, click, correo, escribe, expect, fill, menu, nota, opcion, panel, paso, pestana,
  presentador, preparado, sesion, test, type Page,
} from './demo';

/** Mónica's window, signed in (her login is shown once, in HU-R1). */
async function monica(demo: { ventana(n: string): Promise<Page> }): Promise<Page> {
  const page = await demo.ventana('reclutadora');
  if (!page.url().startsWith(URLS.admin)) await sesion(page, MONICA.correo, `${URLS.admin}/mis-vacantes`);
  await expect(page.locator('mat-sidenav')).toBeVisible();
  return page;
}

/** Opens the HEB vacante from «Mis vacantes» (recruiter) or «Vacantes» (Administrador), unless already on it. */
async function abrirVacante(page: Page, recruiter: boolean): Promise<void> {
  if ((await page.getByRole('heading', { name: VACANTE.nombre }).count()) > 0) return;
  await menu(page, recruiter ? 'Mis vacantes' : 'Vacantes');
  await click(page.locator('tr').filter({ hasText: VACANTE.puesto }).first());
  await expect(page.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
}

const columna = (page: Page, etapa: string) => page.locator(`.kanban-column#${etapa}`);
const tarjeta = (page: Page, nombre: string) => page.locator('.kanban-card').filter({ hasText: nombre });

test('HU-R1 · Activar mi cuenta', async ({ page, demo }) => {
  const r = await demo.ventana('reclutadora');

  // The emailed link lives in the auth emulator, which a snapshot restore does not keep: when section B starts from its
  // snapshot, the link of HU-A5 is gone and the invitation is sent again.
  const since = ahora();
  const ultimo = mails().filter((m) => m.to === MONICA.correo).at(-1);
  const vigente = ultimo && (await (await fetch(firstLink(ultimo.text)!)).text()).includes('missing newPassword');
  if (!vigente) {
    await preparado(page, 'Se reenvía la invitación de Mónica (el enlace del ensayo anterior ya no sirve)', async () => {
      const owner = await as('edgar@demo.test');
      const user = (await owner('GET', '/v1/users')).find((u: { email: string }) => u.email === MONICA.correo);
      await owner('POST', `/v1/users/${user.id}/resend-invitation`);
    });
  }

  await paso(page, 'A Mónica le llega el correo de invitación');
  const mail = await correo(demo, MONICA.correo, 'Tu acceso a la Plataforma', vigente ? undefined : since);
  const link = firstLink(mail.texto)!;

  await preparado(r, 'Mónica define su contraseña con el enlace (en DEV abre la página de Firebase)', async () => {
    const res = await fetch(`${link}&newPassword=${encodeURIComponent(DEMO_PASSWORD)}`);
    if (!res.ok) throw new Error(`Password link: ${res.status} ${await res.text()}`);
  });

  await paso(r, 'Mónica entra a la App Administración con su correo y su contraseña');
  await r.goto(`${URLS.admin}/entrar`);
  await fill(r.getByLabel('Correo'), MONICA.correo);
  await fill(r.getByLabel('Contraseña'), DEMO_PASSWORD);
  await click(r.getByRole('button', { name: 'Entrar' }));
  const menuLateral = r.locator('mat-sidenav');
  await expect(menuLateral).toBeVisible();

  await paso(r, 'Su menú muestra solo Mis vacantes y Mis candidatos: no ve Clientes, Reportes, Usuarios ni Nómina');
  await expect(menuLateral.getByRole('link', { name: 'Mis vacantes' })).toBeVisible();
  await expect(menuLateral.getByRole('link', { name: 'Mis candidatos' })).toBeVisible();
  for (const oculto of ['Clientes', 'Reportes', 'Usuarios', 'Nómina']) await expect(menuLateral.getByText(oculto, { exact: true })).toHaveCount(0);
});

test('HU-R2 · Empezar el día con mis vacantes', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'Mis vacantes lista solo las vacantes donde Mónica es líder o apoyo');
  await menu(r, 'Mis vacantes');
  await expect(r.locator('tr').filter({ hasText: VACANTE.puesto })).toBeVisible();
  await expect(r.locator('tr').filter({ hasText: OTRA_VACANTE.split(' – ')[1] })).toHaveCount(0);

  await paso(r, 'Cada una muestra estatus, solicitadas contra contratadas y días abierta');
  const fila = r.locator('tr').filter({ hasText: VACANTE.puesto });
  await expect(fila).toContainText('Abierta');

  await paso(r, 'La campana muestra sus avisos: «Te asignaron … como líder»');
  await click(r.getByRole('button', { name: 'Avisos' }));
  await expect(r.getByRole('menuitem').filter({ hasText: /Te asignaron/ }).first()).toBeVisible();
  await cerrarTodo(r);

  await paso(r, 'Al abrir la vacante, el Pipeline cuenta los candidatos de cada etapa; no puede crear ni editar vacantes');
  await click(fila);
  await expect(r.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
  await expect(r.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await expect(r.getByRole('button', { name: 'Nueva vacante' })).toHaveCount(0);
});

test('HU-A8 · Capturar el primer candidato (Administrador)', async ({ page, demo }) => {
  await presentador(page);
  await abrirVacante(page, false);
  const since = ahora();

  await paso(page, 'Vacante → Pipeline → Nuevo candidato: persona nueva');
  await pestana(page, 'Pipeline');
  await click(page.getByRole('button', { name: 'Nuevo candidato' }));
  const p = panel(page);
  await click(p.getByText('Crear nueva persona'));
  await fill(p.getByLabel('Nombre(s)'), JUAN.nombres);
  await fill(p.getByLabel('Apellido paterno'), JUAN.paterno);
  await fill(p.getByLabel('Apellido materno'), JUAN.materno);
  await fill(p.getByLabel('CURP'), JUAN.curp);
  await fill(p.getByLabel('Celular'), JUAN.celular);
  await fill(p.getByLabel('Correo'), JUAN.correo);

  await paso(page, 'Fuente y sueldo ofrecido → Guardar');
  await opcion(p.getByRole('combobox', { name: 'Fuente' }), 'Referido');
  await fill(p.getByLabel('Sueldo ofrecido'), VACANTE.sueldo);
  await click(p.getByRole('button', { name: 'Guardar' }));
  await aviso(page, `${JUAN.nombre} agregado`);

  await paso(page, 'La tarjeta aparece en Nuevo y la vacante pasa a En proceso');
  await expect(tarjeta(page, JUAN.nombre)).toBeVisible();
  await expect(columna(page, 'new')).toContainText(JUAN.nombre);
  await expect(page.getByText('En proceso').first()).toBeVisible();

  await paso(page, 'A Juan le llega el correo «Tu postulación: …» con su enlace');
  await correo(demo, JUAN.correo, 'Tu postulación', since);

  await paso(page, 'Si capturo otra persona con la misma CURP, aparece el aviso de duplicado');
  await click(page.getByRole('button', { name: 'Nuevo candidato' }));
  const q = panel(page);
  await click(q.getByText('Crear nueva persona'));
  await fill(q.getByLabel('Nombre(s)'), 'Juan Carlos');
  await fill(q.getByLabel('Apellido paterno'), JUAN.paterno);
  await fill(q.getByLabel('CURP'), JUAN.curp);
  await q.getByLabel('Celular').focus();
  await expect(q.locator('.duplicate')).toContainText(`Ya existe una persona con esa CURP: ${JUAN.nombre}`);

  await paso(page, 'Cancelo: es la misma persona');
  await click(q.getByRole('button', { name: 'Cancelar' }));
  const descartar = page.getByRole('button', { name: 'Descartar' });
  if (await descartar.isVisible()) await click(descartar);
});

test('HU-R3 · Capturar un candidato nuevo (Reclutador)', async ({ demo }) => {
  const r = await monica(demo);
  await abrirVacante(r, true);
  const since = ahora();

  await paso(r, 'Desde la vacante, Nuevo candidato: Ana López, fuente Facebook, sueldo ofrecido');
  await pestana(r, 'Pipeline');
  await click(r.getByRole('button', { name: 'Nuevo candidato' }));
  const p = panel(r);
  await click(p.getByText('Crear nueva persona'));
  await fill(p.getByLabel('Nombre(s)'), ANA.nombres);
  await fill(p.getByLabel('Apellido paterno'), ANA.paterno);
  await fill(p.getByLabel('Apellido materno'), ANA.materno);
  await fill(p.getByLabel('Celular'), ANA.celular);
  await fill(p.getByLabel('Correo'), ANA.correo);
  await opcion(p.getByRole('combobox', { name: 'Fuente' }), 'Facebook');
  await fill(p.getByLabel('Sueldo ofrecido'), VACANTE.sueldo);

  await paso(r, 'El cliente, el puesto y el reclutador vienen de la vacante: no los edita');
  await expect(p.getByRole('combobox', { name: 'Vacante' })).toContainText(VACANTE.puesto);
  await click(p.getByRole('button', { name: 'Guardar' }));
  await aviso(r, `${ANA.nombre} agregado`);
  await expect(tarjeta(r, ANA.nombre)).toBeVisible();

  await paso(r, 'Ana recibe el correo con su enlace');
  await correo(demo, ANA.correo, 'Tu postulación', since);
});

test('HU-R4 · Mover candidatos en el Kanban', async ({ demo }) => {
  const r = await monica(demo);
  await abrirVacante(r, true);
  await pestana(r, 'Pipeline');

  await paso(r, 'Arrastra a Juan de Nuevo a Contactado');
  await arrastrar(tarjeta(r, JUAN.nombre), columna(r, 'contacted'));
  await expect(columna(r, 'contacted')).toContainText(JUAN.nombre);

  await paso(r, 'Y de Contactado a Entrevista');
  await arrastrar(tarjeta(r, JUAN.nombre), columna(r, 'interview'));
  await expect(columna(r, 'interview')).toContainText(JUAN.nombre);

  await paso(r, 'Mover a No apto o Descartado pide un motivo (aquí lo cancela: Ana sigue en proceso)');
  await arrastrar(tarjeta(r, ANA.nombre), columna(r, 'not_suitable'));
  const dialogo = r.getByRole('dialog').filter({ hasText: `No apto: ${ANA.nombre}` });
  await expect(dialogo.getByLabel('Motivo')).toBeVisible();
  await click(dialogo.getByRole('button', { name: 'Cancelar' }));
  await expect(columna(r, 'new')).toContainText(ANA.nombre);

  await paso(r, 'La pestaña Historial de Juan muestra cada cambio de etapa con fecha y autor');
  await click(tarjeta(r, JUAN.nombre).getByRole('button', { name: 'Ver perfil' }));
  await pestana(r, 'Historial');
  await expect(r.getByRole('tabpanel').getByText(/Entrevista/).first()).toBeVisible();
  await expect(r.getByRole('tabpanel').getByText(MONICA.nombre).first()).toBeVisible();
});

test('HU-R5 · Programar una entrevista y escribir notas', async ({ demo }) => {
  const r = await monica(demo);
  if ((await r.getByRole('heading', { name: new RegExp(JUAN.nombre) }).count()) === 0) {
    await menu(r, 'Mis candidatos');
    await click(r.locator('tr').filter({ hasText: JUAN.nombre }).first());
  }

  await paso(r, 'Perfil del candidato → Entrevistas → Programar entrevista: fecha y entrevistador');
  await pestana(r, 'Entrevistas');
  await click(r.getByRole('button', { name: 'Programar entrevista' }));
  const p = panel(r);
  const manana = new Date(Date.now() + 86_400_000);
  const fecha = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}T10:00`;
  await fill(p.getByLabel('Fecha y hora'), fecha);

  await paso(r, 'La lista de entrevistadores es solo el equipo de reclutamiento');
  await click(p.getByRole('combobox', { name: 'Entrevistador' }));
  await expect(r.getByRole('option', { name: MONICA.nombre })).toBeVisible();
  await expect(r.getByRole('option', { name: LAURA.nombre })).toBeVisible();
  await expect(r.getByRole('option', { name: /Gabriela/ })).toHaveCount(0);
  await r.getByRole('option', { name: MONICA.nombre }).click();
  await fill(p.getByLabel('Lugar'), 'HEB Monterrey Centro, recepción');
  await click(p.getByRole('button', { name: 'Guardar' }));
  await aviso(r, 'Entrevista programada');

  await paso(r, 'En Notas escribe una nota con título, lista y negritas');
  const editor = r.locator('[aria-label="Nota"] .ProseMirror');
  await click(editor);
  await click(r.getByRole('button', { name: 'Título 2' }));
  await escribe(r, 'Llamada de primer contacto');
  await r.keyboard.press('Enter');
  await click(r.getByRole('button', { name: 'Lista con viñetas' }));
  await escribe(r, 'Vive a 10 minutos de la sucursal');
  await r.keyboard.press('Enter');
  await escribe(r, 'Disponible para el turno matutino');
  await r.keyboard.press('Enter');
  await r.keyboard.press('Enter');
  await click(r.getByRole('button', { name: 'Negritas' }));
  await escribe(r, 'Confirmar referencias');
  await click(r.getByRole('button', { name: 'Negritas' }));
  await escribe(r, ' antes de la entrevista.');

  await paso(r, 'Guardar nota: aparece arriba con su nombre y fecha. Es interna: ni el cliente ni el candidato la ven');
  await click(r.getByRole('button', { name: 'Guardar nota' }));
  const notaGuardada = r.locator('article.note').first();
  await expect(notaGuardada).toContainText('Llamada de primer contacto');
  await expect(notaGuardada).toContainText(MONICA.nombre);
  await nota(r, 'Nota guardada ✓');
});
