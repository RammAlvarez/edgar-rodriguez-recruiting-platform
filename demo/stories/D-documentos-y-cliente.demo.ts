/**
 * Sección D · Documentos, presentar al candidato y el portal del cliente (HU-R6 → K1 → K2 → K3 antes de Apto → R8 a Apto →
 * K3 desde Apto → K6 la respuesta del cliente → K4 → R7). Windows: Mónica («reclutadora»), Juan's phone («celular»), Gabriela
 * of HEB («cliente»).
 * Snapshot «D» = after section C (Juan's INE and comprobante delivered, his profile complete).
 */
import { as, client, oobCount, waitForOobLink } from '../lib/api.mjs';
import { ANA, HEB, JUAN, MONICA, PEDRO, VACANTE } from './datos';
import { URLS, aviso, click, correo, expect, fill, marcar, menu, opcion, mostrarCorreo, navega, nota, paso, pestana, preparado, test, tokens, type Page } from './demo';
import { celularDeJuan, monica, portalHeb } from './roles';

/** PLAN D154: what Mónica tells the client about Juan. */
const RESUMEN_JUAN = '2 años como auxiliar de limpieza en tienda departamental; disponible para el turno matutino.';
const COMPROBANTE_DE_NUEVO = new URL('../fixtures/comprobante-demo.jpg', import.meta.url).pathname;

/** Juan's profile in Mónica's window. */
async function perfilDeJuan(r: Page): Promise<void> {
  if ((await r.getByRole('heading', { name: new RegExp(JUAN.prosa) }).count()) > 0) return;
  await menu(r, 'Mis candidatos');
  await click(r.locator('tr').filter({ hasText: JUAN.nombre }).first());
  await expect(r.getByRole('heading', { name: new RegExp(JUAN.prosa) })).toBeVisible();
}

/** Presses the app's «Actualizar» (another window changed the data). */
const actualizar = (page: Page) => click(page.getByRole('button', { name: 'Actualizar' }).first());

const filaDoc = (page: Page, nombre: string | RegExp) => page.locator('.row').filter({ hasText: nombre });

test('HU-R6 · Revisar y validar documentos', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'La campana avisa «… subió Identificación oficial»; el aviso abre el perfil de Juan en la pestaña Documentos');
  await actualizar(r);
  await click(r.getByRole('button', { name: /^Avisos/ }));
  const subio = r.getByRole('menuitem').filter({ hasText: /subió Identificación oficial/ }).first();
  await expect(subio).toBeVisible();
  await click(subio);
  await expect(r.getByRole('heading', { name: new RegExp(JUAN.prosa) })).toBeVisible();
  await expect(r.getByRole('tab', { name: 'Documentos', selected: true })).toBeVisible();

  await paso(r, 'El checklist dice «N entregados · N validados»; el % solo cuenta los validados. La INE está Entregada');
  await expect(r.getByText(/\d+ entregados? · \d+ validados?/)).toBeVisible();
  await expect(filaDoc(r, /Identificación oficial/)).toContainText('Entregado');

  await paso(r, 'Validar la INE: el documento se ve junto a «Vigente hasta»; la credencial solo trae el año, así que escribe «2031» → 31/12/2031');
  await click(filaDoc(r, /Identificación oficial/).getByRole('button', { name: 'Validar' }));
  // UX inspection R21: the preview beside the date, and «¿Solo trae el año?».
  await expect(r.getByRole('dialog').locator('iframe[title="Documento"]')).toBeVisible();
  await fill(r.getByRole('dialog').getByLabel('¿Solo trae el año?'), '2031');
  await expect(r.getByRole('dialog').getByLabel('Vigente hasta')).toHaveValue('31/12/2031');
  await click(r.getByRole('dialog').getByRole('button', { name: 'Validar' }));
  await aviso(r, 'Documento validado');
  await expect(filaDoc(r, /Identificación oficial/)).toContainText('Validado');
  await expect(filaDoc(r, /Identificación oficial/)).toContainText(`Validado por ${MONICA.nombre}`);
  await expect(filaDoc(r, /Identificación oficial/)).toContainText('vence 31/12/2031');

  await paso(r, 'Rechazar el comprobante de domicilio: el motivo se elige de una lista («Ilegible»), con un comentario opcional, y le llega a Juan por correo');
  await click(filaDoc(r, 'Comprobante de domicilio').getByRole('button', { name: 'Rechazar' }));
  // PLAN D147: the motivo comes from «Motivos de rechazo de documento»; «Otro» asks for the text the candidate reads.
  await opcion(r.getByRole('dialog').getByLabel('Motivo'), 'Ilegible');
  // PLAN D155 (UX inspection R22): an optional comment, read after the motivo.
  await fill(r.getByRole('dialog').getByLabel('Comentario para la persona'), 'la foto salió borrosa');
  await click(r.getByRole('dialog').getByRole('button', { name: 'Rechazar' }));
  await aviso(r, 'Documento rechazado. Se envió correo al candidato.');
  await correo(demo, JUAN.correo, 'Revisa tu documento: Comprobante de domicilio');
  await nota(r, 'A Juan le llegó un correo con el motivo y el enlace a Mi postulación ✓');

  await paso(r, 'El perfil muestra los datos que capturó Juan: CURP, RFC, NSS, domicilio, fecha de nacimiento');
  await expect(r.getByText(JUAN.curp)).toBeVisible();
  await expect(r.getByText(JUAN.rfc)).toBeVisible();
  await expect(r.getByText(JUAN.nss)).toBeVisible();
  await expect(r.getByText(/Calle Ficticia/)).toBeVisible();

  const phone = await celularDeJuan(demo);
  await paso(phone, 'En su celular, Juan ve «Rechazado» con el motivo y lo sube otra vez');
  const tab = phone.getByRole('tab', { name: 'Mis documentos', exact: true });
  await click(tab);
  // The tab is a route: a reload before it opens would come back to the previous one.
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await phone.reload();
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('Rechazado');
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('Ilegible: la foto salió borrosa');
  await filaDoc(phone, 'Comprobante de domicilio').locator('input[type=file]').setInputFiles(COMPROBANTE_DE_NUEVO);
  await expect(filaDoc(phone, 'Comprobante de domicilio')).toContainText('En revisión');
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
  await paso(k, 'La primera vez acepta el aviso de privacidad y el compromiso de confidencialidad sobre los candidatos');
  await marcar(k.getByRole('checkbox', { name: /He leído el aviso de privacidad/ }));
  await click(k.getByRole('button', { name: 'Continuar' }));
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
  await k.reload();
  const tarjeta = k.locator('a.card').filter({ hasText: VACANTE.puesto });
  await expect(tarjeta).toBeVisible();
  await expect(k.locator('a.card').filter({ hasText: 'Cajero' })).toHaveCount(0);

  await paso(k, 'Cada tarjeta: estatus, solicitadas contra contratadas, días abierta, la responsable con su celular y candidatos por etapa');
  await expect(tarjeta).toContainText('0 de 2 contratados');
  await expect(tarjeta).toContainText(`Responsable: ${MONICA.nombre} · ${MONICA.celular}`);
  await expect(tarjeta.getByLabel('Candidatos por etapa')).toBeVisible();

  await paso(k, 'En la vacante, «Datos de la vacante»: lo que pidió (puesto, plazas, horario, zona, sueldo, prestaciones), sin sexo ni edad');
  await click(tarjeta);
  await expect(k.getByRole('heading', { name: new RegExp(VACANTE.puesto) })).toBeVisible();
  const datos = k.locator('section').filter({ has: k.getByRole('heading', { name: 'Datos de la vacante' }) });
  await expect(datos).toContainText(VACANTE.horario);
  await expect(datos).toContainText('Bono de asistencia');
  await expect(k.getByText(/Sexo|Edad|18-45/)).toHaveCount(0);
});

test('HU-K3 · Ver candidatos con privacidad: antes de Apto', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Antes de Apto solo ve iniciales, etapa y fecha de captura (la fuente es interna)');
  const juan = k.locator('.candidate').filter({ hasText: 'En entrevista' }).first();
  await expect(juan.locator('.name.masked')).toBeVisible();
  await expect(k.getByText(JUAN.nombre)).toHaveCount(0);
  await expect(k.getByText(JUAN.prosa)).toHaveCount(0);
  await expect(juan).toContainText('Capturado el');
});

test('HU-R8 · Presentar al candidato: Apto', async ({ demo }) => {
  const r = await monica(demo);
  await paso(r, 'Mónica escribe el «Resumen para el cliente»: lo que Gabriela leerá junto al nombre de Juan');
  await perfilDeJuan(r);
  // PLAN D154 (UX inspection CL2).
  await click(r.locator('section').filter({ has: r.getByRole('heading', { name: 'Resumen para el cliente' }) }).getByRole('button'));
  await fill(r.getByRole('dialog').getByLabel('Resumen'), RESUMEN_JUAN);
  await click(r.getByRole('dialog').getByRole('button', { name: 'Guardar' }));
  await aviso(r, 'Resumen guardado');

  await paso(r, 'Mónica mueve a Juan a Apto: lo presenta al cliente');
  await click(r.getByRole('button').filter({ hasText: 'Entrevista' }).first());
  await click(r.getByRole('menuitem', { name: 'Mover a Apto' }));
  await aviso(r, /Apto/);

  await preparado(r, 'Mónica también presentó a Ana (no autorizó compartir sus datos) y a Pedro Sánchez, que sí lo autorizó en su aviso', async () => {
    const owner = await as('edgar@demo.test');
    const lista = async () => (await owner('GET', '/v1/candidates')) as { id: string; fullName: string; stage: string; openingId: string }[];
    const juan = (await lista()).find((c) => c.fullName === JUAN.nombre)!;
    if (!(await lista()).some((c) => c.fullName === PEDRO.nombre)) {
      await owner('POST', '/v1/candidates', {
        personId: null,
        person: {
          firstNames: PEDRO.nombres, lastNamePaternal: PEDRO.paterno, lastNameMaternal: PEDRO.materno, birthDate: null, birthState: null, gender: null,
          isForeign: false, curp: null, rfc: null, nss: null, mobilePhone: PEDRO.celular, email: PEDRO.correo, street: null, extNumber: null,
          neighborhood: null, postalCode: null, municipality: null, state: null, source: null, notes: null,
        },
        jobOpeningId: juan.openingId, source: 'job_board', offeredSalary: VACANTE.sueldo, comments: null, capturedAt: null,
      });
    }
    // Pedro accepts the aviso in his app (as Juan did in HU-C1) and authorises sharing his data with the company.
    const pedroApi = client((await tokens(PEDRO.correo)).idToken);
    const status = await pedroApi('GET', '/v1/candidate-portal/privacy-notice');
    await pedroApi('POST', '/v1/candidate-portal/privacy-notice', { version: status.current.version, dataUse: true, clientTransfer: true, talentPool: true });
    const orden = ['new', 'contacted', 'interview', 'suitable'];
    for (const persona of [ANA.nombre, PEDRO.nombre]) {
      const c = (await lista()).find((x) => x.fullName === persona)!;
      for (const stage of orden.slice(orden.indexOf(c.stage) + 1)) await owner('POST', `/v1/candidates/${c.id}/stage`, { stage, reason: null, hiredAt: null });
    }
  });

  const phone = await celularDeJuan(demo);
  await paso(phone, 'Juan ve su nueva etapa al actualizar Mi avance');
  const tab = phone.getByRole('tab', { name: 'Mi avance', exact: true });
  await click(tab);
  // The tab is a route: a reload before it opens would come back to the previous one.
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await phone.reload();
  await expect(phone.getByText('Te seleccionamos para presentarte con la empresa')).toBeVisible();
});

test('HU-K3 · Ver candidatos con privacidad: desde Apto', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Juan autorizó compartir sus datos (HU-C1): desde Apto el cliente ve su nombre, el resumen de Mónica, el sueldo ofrecido, la entrevista y el % de documentos validados');
  await k.reload();
  const juan = k.locator('.candidate').filter({ hasText: JUAN.prosa });
  await expect(juan).toBeVisible();
  await expect(juan).toContainText(RESUMEN_JUAN);
  await expect(juan).toContainText('Sueldo ofrecido');
  await expect(juan).toContainText('Entrevista');
  await expect(juan).toContainText('Documentos validados');

  await paso(k, 'Ana también es Apto, pero no autorizó compartir sus datos: el cliente sigue viendo sus iniciales');
  const ana = k.locator('.candidate').filter({ hasText: 'Pendiente de autorización del candidato' });
  await expect(ana).toHaveCount(1);
  await expect(ana.locator('.name.masked')).toBeVisible();
  await expect(k.getByText(ANA.prosa)).toHaveCount(0);
  await expect(k.locator('.candidate').filter({ hasText: PEDRO.prosa })).toBeVisible();

  await paso(k, 'Nunca ve los documentos personales, las notas internas ni exportaciones');
  await expect(k.getByText('Llamada de primer contacto')).toHaveCount(0);
  await expect(k.getByRole('button', { name: /Exportar|Ver documento/ })).toHaveCount(0);
});

test('HU-K6 · Responder sobre un candidato (Cliente)', async ({ demo }) => {
  const k = await portalHeb(demo);
  const respuesta = (persona: string) => k.getByRole('group', { name: `Tu respuesta sobre ${persona}` });

  await paso(k, 'En cada candidato que ve por nombre, Gabriela responde: «Me interesa · Agendar entrevista · No me interesa». Juan le interesa');
  await click(respuesta(JUAN.prosa).getByRole('button', { name: 'Me interesa', exact: true }));
  await aviso(k, `Respuesta enviada. Le avisamos a ${MONICA.nombre}.`);
  await expect(k.locator('.candidate').filter({ hasText: JUAN.prosa })).toContainText('Tu respuesta: Me interesa');

  await paso(k, 'Pedro no le interesa: elige el motivo de una lista y lo envía');
  await click(respuesta(PEDRO.prosa).getByRole('button', { name: 'No me interesa', exact: true }));
  const pedro = k.locator('.candidate').filter({ hasText: PEDRO.prosa });
  await opcion(pedro.getByRole('combobox', { name: 'Motivo' }), 'Le falta experiencia');
  await fill(pedro.getByLabel('Notas para el equipo (opcional)'), 'Buscamos a alguien con experiencia en tiendas.');
  await click(pedro.getByRole('button', { name: 'Enviar respuesta' }));
  await expect(pedro).toContainText('Tu respuesta: No me interesa');

  const r = await monica(demo);
  await paso(r, 'A Mónica le llega a la campana: «Al cliente le interesa Juan…»; el aviso abre su perfil');
  await actualizar(r);
  await click(r.getByRole('button', { name: /^Avisos/ }));
  await expect(r.getByRole('menuitem').filter({ hasText: `Al cliente le interesa ${JUAN.prosa}` }).first()).toBeVisible();
  await expect(r.getByRole('menuitem').filter({ hasText: `Al cliente no le interesa ${PEDRO.prosa}` }).first()).toBeVisible();
  await click(r.getByRole('menuitem').filter({ hasText: `Al cliente le interesa ${JUAN.prosa}` }).first());
  await expect(r.getByRole('heading', { name: new RegExp(JUAN.prosa) })).toBeVisible();

  await paso(r, 'Y en «Mi día», «Respuestas del cliente», con el motivo, hasta que mueva al candidato. Abajo, Ana: pendiente de autorización');
  await menu(r, 'Mi día');
  const respuestas = r.locator('section').filter({ has: r.getByRole('heading', { name: /Respuestas del cliente/ }) });
  await expect(respuestas).toContainText(JUAN.prosa);
  await expect(respuestas).toContainText(PEDRO.prosa);
  await expect(respuestas).toContainText('Le falta experiencia');
  const pendientes = r.locator('section').filter({ has: r.getByRole('heading', { name: /Pendientes de autorización/ }) });
  await expect(pendientes).toContainText(ANA.prosa);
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
  await paso(r, 'La campana le avisa a Mónica «El cliente comentó…»; el aviso abre la vacante');
  await actualizar(r);
  await click(r.getByRole('button', { name: 'Avisos' }));
  const avisoComentario = r.getByRole('menuitem').filter({ hasText: /El cliente comentó/ }).first();
  await expect(avisoComentario).toBeVisible();
  await click(avisoComentario);
  await expect(r.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();

  await paso(r, 'Pestaña Comentarios del cliente (en la vacante, no en el perfil del candidato): ahí está el comentario');
  await pestana(r, 'Comentarios del cliente');
  await actualizar(r);
  await expect(r.getByRole('tabpanel').getByText(/inducción/)).toBeVisible();

  await paso(r, 'Le responde: «Respuesta visible para el cliente» (la otra opción es una nota interna) → Enviar al cliente');
  await click(r.getByText('Respuesta visible para el cliente', { exact: true }));
  await fill(r.getByLabel('Respuesta para el cliente'), 'Sí, Juan confirmó. Llegará el lunes a las 7:00 con su INE.');
  await click(r.getByRole('button', { name: 'Enviar al cliente' }));
  await expect(r.getByRole('tabpanel').getByText(/Juan confirmó/)).toBeVisible();

  const k = await portalHeb(demo);
  await paso(k, 'La respuesta aparece en el portal del cliente');
  await k.reload();
  await expect(k.locator('.message').filter({ hasText: 'Juan confirmó' })).toBeVisible();
  await nota(k, 'Gabriela ya tiene la respuesta, sin llamar ✓');
});
