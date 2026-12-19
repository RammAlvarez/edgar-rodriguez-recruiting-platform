/**
 * Sección D · Documentos, presentar al candidato y el portal del cliente (HU-R6 → R8 a Apto; HU-K1 → K3 antes y después de
 * Apto → K4 → R7). Windows: Mónica («reclutadora»), Juan's phone («celular»), Gabriela of HEB («cliente»).
 * Snapshot «D» = after section C (Juan's INE and comprobante delivered, his profile complete).
 */
import { as, oobCount, waitForOobLink } from '../lib/api.mjs';
import { HEB, JUAN, MONICA, VACANTE } from './datos';
import { URLS, aviso, cerrarTodo, click, correo, expect, fill, menu, mostrarCorreo, navega, nota, paso, pestana, preparado, test, type Page } from './demo';
import { celularDeJuan, monica, portalHeb } from './roles';

const COMPROBANTE_DE_NUEVO = new URL('../fixtures/comprobante-demo.jpg', import.meta.url).pathname;

/** Juan's profile in Mónica's window. */
async function perfilDeJuan(r: Page): Promise<void> {
  if ((await r.getByRole('heading', { name: new RegExp(JUAN.nombre) }).count()) > 0) return;
  await menu(r, 'Mis candidatos');
  await click(r.locator('tr').filter({ hasText: JUAN.nombre }).first());
  await expect(r.getByRole('heading', { name: new RegExp(JUAN.nombre) })).toBeVisible();
}

/** Presses the app's «Actualizar» (another window changed the data). */
const actualizar = (page: Page) => click(page.getByRole('button', { name: 'Actualizar' }).first());

const filaDoc = (page: Page, nombre: string | RegExp) => page.locator('.row').filter({ hasText: nombre });

test('HU-R6 · Revisar y validar documentos', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'La campana avisa «… subió Identificación oficial»');
  await actualizar(r);
  await click(r.getByRole('button', { name: 'Avisos' }));
  await expect(r.getByRole('menuitem').filter({ hasText: /Identificación oficial/ }).first()).toBeVisible();
  await cerrarTodo(r);

  await paso(r, 'Pestaña Documentos de Juan: el checklist con su % de avance; la INE está Entregada');
  await perfilDeJuan(r);
  await pestana(r, 'Documentos');
  await expect(r.getByText(/de \d+ obligatorios entregados/)).toBeVisible();
  await expect(filaDoc(r, /Identificación oficial/)).toContainText('Entregado');

  await paso(r, 'Validar la INE → Validado');
  await click(filaDoc(r, /Identificación oficial/).getByRole('button', { name: 'Validar' }));
  await aviso(r, 'Documento validado');
  await expect(filaDoc(r, /Identificación oficial/)).toContainText('Validado');

  await paso(r, 'Rechazar el comprobante de domicilio, con motivo');
  await click(filaDoc(r, 'Comprobante de domicilio').getByRole('button', { name: 'Rechazar' }));
  await fill(r.getByRole('dialog').getByLabel('Motivo'), 'La foto salió borrosa; súbelo otra vez, por favor.');
  await click(r.getByRole('dialog').getByRole('button', { name: 'Rechazar' }));
  await aviso(r, 'Documento rechazado');

  await paso(r, 'El perfil muestra los datos que capturó Juan: CURP, RFC, domicilio, fecha de nacimiento');
  await expect(r.getByText(JUAN.curp)).toBeVisible();
  await expect(r.getByText(JUAN.rfc)).toBeVisible();
  await expect(r.getByText(/Calle Ficticia/)).toBeVisible();

  const phone = await celularDeJuan(demo);
  await paso(phone, 'En su celular, Juan ve «Rechazado» con el motivo y lo sube otra vez');
  await click(phone.getByRole('tab', { name: 'Mis documentos', exact: true }));
  await actualizar(phone);
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('Rechazado');
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('borrosa');
  await filaDoc(phone, 'Comprobante de domicilio').locator('input[type=file]').setInputFiles(COMPROBANTE_DE_NUEVO);
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('Entregado');
});

test('HU-K1 · Entrar al portal (Cliente)', async ({ page, demo }) => {
  await paso(page, 'El correo de invitación de Gabriela (HEB) la lleva al Portal de clientes, no a la App Administración');
  const mail = await correo(demo, HEB.contacto.correo, 'Portal de clientes');
  expect(mail.link?.startsWith(URLS.clients)).toBe(true);

  const k = await demo.ventana('cliente');
  await paso(k, 'Escribe su correo y pide el enlace de acceso');
  await navega(k, mail.link!);
  const antes = await oobCount(HEB.contacto.correo);
  await fill(k.getByLabel('Correo', { exact: true }), HEB.contacto.correo);
  await click(k.getByRole('button', { name: 'Enviar enlace' }));
  await expect(k.getByRole('status')).toContainText('Te enviamos un enlace');

  await paso(k, 'Con el enlace que le llega entra, sin contraseña');
  const link = await waitForOobLink(HEB.contacto.correo, { after: antes });
  await mostrarCorreo(demo, HEB.contacto.correo, 'Inicia sesión en el Portal de clientes', `Para entrar al Portal de clientes, abre este enlace:\n\n${link}`);
  await navega(k, link);
  await expect(k.getByRole('heading', { name: 'Mis vacantes' })).toBeVisible();
});

test('HU-K2 · Ver mis vacantes (Cliente)', async ({ page, demo }) => {
  await preparado(page, 'HEB tiene otra vacante, «Cajero», sin «Visible en el portal del cliente»', async () => {
    const owner = await as('edgar@demo.test');
    const openings = await owner('GET', '/v1/openings');
    if (openings.some((o: { displayName: string }) => o.displayName.startsWith('HEB – Cajero'))) return;
    const heb = (await owner('GET', '/v1/clients')).find((c: { shortName: string }) => c.shortName === HEB.nombreCorto);
    const zone = (await owner('GET', '/v1/catalogs')).zones.find((z: { nameEs: string }) => z.nameEs === HEB.sitio.zona);
    await owner('POST', '/v1/openings', {
      clientId: heb.id, zoneId: zone.id, positionName: 'Cajero', headcountRequested: 1, monthlySalary: '10500.00', benefits: null,
      schedule: null, paymentBankIds: null, educationLevelId: null, yearsExperience: null, requiredExperience: null,
      genderRequirement: 'unspecified', ageRange: null, priority: 'low', leadRecruiterId: null, documentTemplateId: null,
      visibleToClient: false, notes: null, requestedAt: null,
    });
  });

  const k = await portalHeb(demo);
  await paso(k, 'Mis vacantes muestra solo las vacantes de HEB marcadas como visibles: «Cajero» no aparece');
  await actualizar(k);
  const tarjeta = k.locator('a.card').filter({ hasText: VACANTE.nombre });
  await expect(tarjeta).toBeVisible();
  await expect(k.locator('a.card').filter({ hasText: 'Cajero' })).toHaveCount(0);

  await paso(k, 'Cada tarjeta: estatus, solicitadas contra contratadas, días abierta, reclutadora líder y candidatos por etapa');
  await expect(tarjeta).toContainText('0 de 2 contratados');
  await expect(tarjeta).toContainText(`Reclutador líder: ${MONICA.nombre}`);
  await expect(tarjeta.getByLabel('Candidatos por etapa')).toBeVisible();

  await paso(k, 'No ve el sexo ni la edad que pidió en la vacante');
  await click(tarjeta);
  await expect(k.getByRole('heading', { name: new RegExp(VACANTE.nombre) })).toBeVisible();
  await expect(k.getByText(/Sexo|Edad|18-45/)).toHaveCount(0);
});

test('HU-K3 · Ver candidatos con privacidad: antes de Apto', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Antes de Apto solo ve iniciales, fuente, etapa y fecha de captura');
  const juan = k.locator('.candidate').filter({ hasText: 'En entrevista' }).first();
  await expect(juan.locator('.name.masked')).toBeVisible();
  await expect(k.getByText(JUAN.nombre)).toHaveCount(0);
  await expect(juan).toContainText('capturado el');
});

test('HU-R8 · Presentar al candidato: Apto', async ({ demo }) => {
  const r = await monica(demo);
  await paso(r, 'Mónica mueve a Juan a Apto: lo presenta al cliente');
  await perfilDeJuan(r);
  await click(r.getByRole('button').filter({ hasText: 'Entrevista' }).first());
  await click(r.getByRole('menuitem', { name: 'Mover a Apto' }));
  await aviso(r, /Apto/);

  const phone = await celularDeJuan(demo);
  await paso(phone, 'Juan ve su nueva etapa al actualizar Mi postulación');
  await click(phone.getByRole('tab', { name: 'Mi postulación', exact: true }));
  await actualizar(phone);
  await expect(phone.getByText('Te seleccionamos para presentarte con la empresa')).toBeVisible();
});

test('HU-K3 · Ver candidatos con privacidad: desde Apto', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Desde Apto el cliente ve el nombre completo, el sueldo ofrecido, la entrevista y el % de documentos');
  await actualizar(k);
  const juan = k.locator('.candidate').filter({ hasText: JUAN.nombre });
  await expect(juan).toBeVisible();
  await expect(juan).toContainText('Sueldo ofrecido');
  await expect(juan).toContainText('Entrevista');
  await expect(juan).toContainText('Documentos');

  await paso(k, 'Nunca ve los documentos personales, las notas internas ni exportaciones');
  await expect(k.getByText('Llamada de primer contacto')).toHaveCount(0);
  await expect(k.getByRole('button', { name: /Exportar|Ver documento/ })).toHaveCount(0);
});

test('HU-K4 · Comentar con el reclutador (Cliente)', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'En la vacante, Gabriela escribe un comentario → aparece en la conversación');
  await fill(k.getByLabel('Escribe un comentario'), '¿Juan puede presentarse el lunes a las 7:00 para la inducción?');
  await click(k.getByRole('button', { name: 'Enviar' }));
  await expect(k.locator('.message.mine').filter({ hasText: 'inducción' })).toBeVisible();
});

test('HU-R7 · Responder al cliente', async ({ demo }) => {
  const r = await monica(demo);
  await paso(r, 'En la vacante (no en el perfil del candidato), pestaña Comentarios del cliente: Mónica ve el comentario');
  await menu(r, 'Mis vacantes');
  await click(r.locator('tr').filter({ hasText: VACANTE.puesto }).first());
  await pestana(r, 'Comentarios del cliente');
  await actualizar(r);
  await expect(r.getByRole('tabpanel').getByText(/inducción/)).toBeVisible();

  await paso(r, 'Le responde, visible para el cliente → Publicar');
  await fill(r.getByLabel('Escribe un comentario'), 'Sí, Juan confirmó. Llegará el lunes a las 7:00 con su INE.');
  const visible = r.getByRole('checkbox', { name: 'Visible para el cliente' });
  if (!(await visible.isChecked())) await click(visible);
  await click(r.getByRole('button', { name: 'Publicar' }));
  await expect(r.getByRole('tabpanel').getByText(/Juan confirmó/)).toBeVisible();

  const k = await portalHeb(demo);
  await paso(k, 'La respuesta aparece en el portal del cliente');
  await actualizar(k);
  await expect(k.locator('.message').filter({ hasText: 'Juan confirmó' })).toBeVisible();
  await nota(k, 'Gabriela ya tiene la respuesta, sin llamar ✓');
});
