/**
 * Sección B · Reclutador — el día a día (HU-R1 → A8/R3 → R4 → R5 → R2 «Mi día»). Mónica works in her own window («reclutadora»);
 * the presenter's window is the Administrador. Snapshot «B» = after section A.
 */
import { as, firstLink, mails, setupLinkWorks } from '../lib/api.mjs';
import { monica } from './roles';
import { ANA, JUAN, LAURA, MONICA, OTRA_VACANTE, VACANTE } from './datos';
import {
  DEMO_PASSWORD, ahora, arrastrar, cerrarLista, aviso, click, correo, escribe, expect, fill, menu, navega, nota, opcion, panel, paso, pestana,
  presentador, preparado, test, type Page,
} from './demo';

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
  const vigente = !!ultimo && (await setupLinkWorks(firstLink(ultimo.text)));
  if (!vigente) {
    await preparado(page, 'Se reenvía la invitación de Mónica (el enlace del ensayo anterior ya no sirve)', async () => {
      const owner = await as('edgar@demo.test');
      const user = (await owner('GET', '/v1/users')).find((u: { email: string }) => u.email === MONICA.correo);
      await owner('POST', `/v1/users/${user.id}/resend-invitation`);
    });
  }

  await paso(page, 'A Mónica le llega el correo «Tu acceso a Workforce Solutions»');
  const mail = await correo(demo, MONICA.correo, 'Tu acceso a Workforce Solutions', vigente ? undefined : since);
  const link = firstLink(mail.texto)!;

  await paso(r, 'El enlace abre «Define tu contraseña», en español y con su correo: la escribe dos veces y entra');
  await navega(r, link);
  await expect(r.getByText(MONICA.correo)).toBeVisible();
  await fill(r.getByLabel('Contraseña nueva'), DEMO_PASSWORD);
  await fill(r.getByLabel('Confirma la contraseña'), DEMO_PASSWORD);
  await click(r.getByRole('button', { name: 'Guardar y entrar' }));
  const menuLateral = r.locator('mat-sidenav');
  await expect(menuLateral).toBeVisible();

  await paso(r, 'Entra a «Mi día». Su menú muestra solo Mi día, Mis vacantes y Mis candidatos: no ve Clientes, Reportes, Usuarios ni Nómina');
  await expect(r.getByRole('heading', { name: /^Mi día/ })).toBeVisible();
  await expect(menuLateral.getByRole('link', { name: 'Mi día' })).toBeVisible();
  await expect(menuLateral.getByRole('link', { name: 'Mis vacantes' })).toBeVisible();
  await expect(menuLateral.getByRole('link', { name: 'Mis candidatos' })).toBeVisible();
  for (const oculto of ['Clientes', 'Reportes', 'Usuarios', 'Nómina']) await expect(menuLateral.getByText(oculto, { exact: true })).toHaveCount(0);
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
  await click(p.getByRole('button', { name: 'Guardar', exact: true }));
  await aviso(page, `Se agregó a ${JUAN.prosa}`);

  await paso(page, 'La tarjeta aparece en Nuevo y la vacante pasa a En proceso');
  await expect(tarjeta(page, JUAN.prosa)).toBeVisible();
  await expect(columna(page, 'new')).toContainText(JUAN.prosa);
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

  await paso(r, 'Desde la vacante, Nuevo candidato: busca a Ana López; no está registrada, así que «Crear nueva persona» lleva su nombre ya escrito');
  await pestana(r, 'Pipeline');
  await click(r.getByRole('button', { name: 'Nuevo candidato' }));
  const p = panel(r);
  await click(p.getByText('Buscar persona ya capturada'));
  // UX inspection R5 (PLAN D155): a search with no match offers the capture, with what was typed.
  await fill(p.getByRole('combobox', { name: 'Nombre, CURP o celular' }), `${ANA.nombres} ${ANA.paterno} ${ANA.materno}`);
  await click(r.getByRole('option', { name: /No encontramos a nadie/ }));
  await expect(p.getByLabel('Nombre(s)')).toHaveValue(ANA.nombres);
  await expect(p.getByLabel('Apellido materno')).toHaveValue(ANA.materno);

  await paso(r, 'Completa celular, correo, fuente Facebook y sueldo ofrecido');
  await fill(p.getByLabel('Celular'), ANA.celular);
  await fill(p.getByLabel('Correo'), ANA.correo);
  await opcion(p.getByRole('combobox', { name: 'Fuente' }), 'Facebook');
  await fill(p.getByLabel('Sueldo ofrecido'), VACANTE.sueldo);

  await paso(r, 'El cliente, el puesto y el reclutador vienen de la vacante: no los edita');
  await expect(p.getByRole('combobox', { name: 'Vacante' })).toContainText(VACANTE.puesto);
  await click(p.getByRole('button', { name: 'Guardar', exact: true }));
  await aviso(r, `Se agregó a ${ANA.prosa}`);
  await expect(tarjeta(r, ANA.prosa)).toBeVisible();

  await paso(r, 'Ana recibe el correo con su enlace');
  await correo(demo, ANA.correo, 'Tu postulación', since);
});

test('HU-R4 · Mover candidatos en el Kanban', async ({ demo }) => {
  const r = await monica(demo);
  await abrirVacante(r, true);
  await pestana(r, 'Pipeline');

  await paso(r, 'Arrastra a Juan de Nuevo a Contactado');
  await arrastrar(tarjeta(r, JUAN.prosa), columna(r, 'contacted'));
  await expect(columna(r, 'contacted')).toContainText(JUAN.prosa);

  await paso(r, 'No apto y Descartado están juntos en «Cerrados». Soltar ahí pide un motivo de una lista (aquí lo cancela: Ana sigue en proceso)');
  await arrastrar(tarjeta(r, ANA.prosa), columna(r, 'not_suitable'));
  const dialogo = r.getByRole('dialog').filter({ hasText: `No apto: ${ANA.prosa}` });
  await click(dialogo.getByRole('combobox', { name: 'Motivo' }));
  await expect(r.getByRole('option', { name: 'No cumple el perfil' })).toBeVisible();
  await expect(r.getByRole('option', { name: 'Otro' })).toBeVisible();
  await cerrarLista(r);
  await click(dialogo.getByRole('button', { name: 'Cancelar' }));
  await expect(columna(r, 'new')).toContainText(ANA.prosa);
  await nota(r, 'Los motivos son un catálogo que el Administrador edita en Catálogos; «Otro» pide el texto');

  await paso(r, 'Sin arrastrar: «Mover a…» en la tarjeta de Ana → Contactado');
  await click(r.getByRole('button', { name: `Mover a… ${ANA.prosa}` }));
  await click(r.getByRole('menuitem', { name: 'Mover a Contactado' }));
  await expect(columna(r, 'contacted')).toContainText(ANA.prosa);
});

test('HU-R5 · Programar una entrevista y escribir notas', async ({ demo }) => {
  const r = await monica(demo);
  await abrirVacante(r, true);
  await pestana(r, 'Pipeline');

  await paso(r, 'Arrastra a Juan a Entrevista: se abre «Programar entrevista», con Mónica como entrevistadora y el sitio de HEB como lugar');
  await arrastrar(tarjeta(r, JUAN.prosa), columna(r, 'interview'));
  await expect(columna(r, 'interview')).toContainText(JUAN.prosa);
  const p = panel(r);
  await expect(p.getByRole('heading', { name: 'Programar entrevista' })).toBeVisible();
  await expect(p.getByRole('combobox', { name: 'Lugar' })).toHaveValue(/Monterrey Centro/);
  const manana = new Date(Date.now() + 86_400_000);
  const fecha = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;
  // UX inspection T4: the date, then the hour from a list (every 30 minutes).
  await fill(p.getByLabel('Fecha', { exact: true }), fecha);
  await opcion(p.getByRole('combobox', { name: 'Hora' }), '10:00');

  await paso(r, 'Entrevistador: el equipo de reclutamiento o «Con el cliente». Aquí entrevista Gabriela, la gerente de HEB');
  await click(p.getByRole('combobox', { name: 'Entrevistador' }));
  await expect(r.getByRole('option', { name: MONICA.nombre })).toBeVisible();
  await expect(r.getByRole('option', { name: LAURA.nombre })).toBeVisible();
  await expect(r.getByRole('option', { name: /Gabriela/ })).toHaveCount(0);
  await r.getByRole('option', { name: 'Con el cliente' }).click();
  await opcion(p.getByRole('combobox', { name: 'Contacto del cliente' }), /Gabriela Villarreal/);
  await click(p.getByRole('button', { name: 'Guardar', exact: true }));
  await aviso(r, 'Entrevista programada');
  await correo(demo, JUAN.correo, 'Tu entrevista');
  await nota(r, 'A Juan le llegó el correo con la fecha, la hora y el lugar ✓');

  await paso(r, 'En el perfil de Juan, Notas: escribe una nota con título, lista y negritas');
  await click(tarjeta(r, JUAN.prosa).getByRole('button', { name: 'Ver perfil' }));
  await expect(r.getByRole('heading', { name: new RegExp(JUAN.prosa) })).toBeVisible();
  const editor = r.locator('[aria-label="Nota"] .ProseMirror');
  await click(editor);
  await click(r.getByRole('button', { name: 'Subtítulo' }));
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

  await paso(r, 'La pestaña Historial muestra cada cambio de etapa con fecha y autor, y los correos que se le enviaron');
  await pestana(r, 'Historial');
  await expect(r.getByRole('tabpanel').getByText(/Entrevista/).first()).toBeVisible();
  await expect(r.getByRole('tabpanel').getByText(MONICA.nombre).first()).toBeVisible();
  await expect(r.getByRole('tabpanel').getByText(/Correo a/).first()).toBeVisible();
  await click(r.getByRole('button', { name: 'Cerrar perfil' }));
});

test('HU-R2 · Empezar el día con «Mi día»', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, '«Mi día» es su pantalla de inicio: lo que le toca hoy. Mañana entrevistan a Juan');
  await menu(r, 'Mi día');
  const entrevistas = r.locator('section').filter({ has: r.getByRole('heading', { name: /Entrevistas de hoy y mañana/ }) });
  await expect(entrevistas).toContainText(JUAN.prosa);
  await expect(r.getByRole('heading', { name: /Documentos por revisar/ })).toBeVisible();
  await expect(r.getByRole('heading', { name: /Comentarios del cliente sin responder/ })).toBeVisible();
  await expect(r.getByRole('heading', { name: /Respuestas del cliente/ })).toBeVisible();
  await nota(r, 'También: candidatos detenidos 5 días o más y los que faltan de autorizar sus datos');

  await paso(r, 'Mis vacantes abre en «Activas»: solo las suyas, con su rol y cuántos lleva contratados («0 de 2»); «Oculta» solo si el cliente no la ve');
  await menu(r, 'Mis vacantes');
  const fila = r.locator('tr').filter({ hasText: VACANTE.puesto });
  // PLAN D156 (UX inspection R12): «Contratados» as «0 de 2»; no «Visible» chip on every row.
  await expect(fila).toContainText('0 de 2');
  await expect(fila).not.toContainText('Visible');
  await expect(fila).toContainText('Líder');
  await expect(r.locator('tr').filter({ hasText: OTRA_VACANTE.split(' – ')[1] })).toHaveCount(0);
  await expect(r.getByRole('button', { name: 'Nueva vacante' })).toHaveCount(0);

  await paso(r, 'La campana: «Te asignaron … como líder». Cada aviso abre la vacante o el candidato en la pestaña correcta');
  await click(r.getByRole('button', { name: /^Avisos/ }));
  const asignada = r.getByRole('menuitem').filter({ hasText: /Te asignaron/ }).first();
  await expect(asignada).toBeVisible();
  await click(asignada);

  await paso(r, 'En la vacante ve el Pipeline y «Datos de la vacante»; no puede editarla (solo comentar)');
  await expect(r.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
  await expect(r.getByRole('button', { name: 'Editar' })).toHaveCount(0);
  await pestana(r, 'Datos de la vacante');
  await expect(r.getByRole('tabpanel').getByText(VACANTE.horario)).toBeVisible();
  await pestana(r, 'Pipeline');
});
