/**
 * Sección E · Cierre (HU-R8 contratar → R10 ¿Se presentó? → K5 → A10 «Cerrar a los demás» y reportes → A13 aviso de
 * privacidad → R9 → A12; extras: A9 «Ver como reclutador» y A14 desactivar a un reclutador).
 * Snapshot «E» = after section D (Juan, Ana and Pedro in Apto; the client answered on Juan and Pedro; the comment answered).
 */
import { as, signUp } from '../lib/api.mjs';
import { ANA, CARLOS, HEB, JUAN, LAURA, MONICA, OTRA_VACANTE, PEDRO, VACANTE, VACANTE_CUMBRES } from './datos';
import {
  URLS, aviso, click, correo, escribe, expect, fill, marcar, menu, nota, opcion, panel, paso, pega, pestana, presentador, preparado,
  sesion, test, type Page,
} from './demo';
import { celularDeJuan, monica, portalHeb } from './roles';

const actualizar = (page: Page) => click(page.getByRole('button', { name: 'Actualizar' }).first());

/**
 * A candidate's profile in Mónica's window, from «Mis candidatos» on its HEB application. The list opens on «Activas»
 * (PLAN D142): a Contratado needs «Todas».
 */
async function perfil(r: Page, persona: { nombre: string; prosa: string }, todas = false): Promise<void> {
  if ((await r.getByRole('heading', { name: new RegExp(persona.prosa) }).count()) > 0) return;
  await menu(r, 'Mis candidatos');
  if (todas) await opcion(r.getByRole('combobox', { name: 'Postulaciones' }), 'Todas');
  await click(r.locator('tr').filter({ hasText: persona.nombre }).filter({ hasText: VACANTE.puesto }).first());
  await expect(r.getByRole('heading', { name: new RegExp(persona.prosa) })).toBeVisible();
}

/** Today as yyyy-MM-dd in the presenter's machine (the demo runs in Monterrey). */
function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** «Mover a Contratado» from the profile's stage button: opens «Contratar a …» (the fecha de ingreso starts empty, PLAN D150). */
async function abrirContratar(r: Page, nombre: string, etapaActual: string) {
  await click(r.getByRole('button').filter({ hasText: etapaActual }).first());
  await click(r.getByRole('menuitem', { name: 'Mover a Contratado' }));
  const dialogo = r.getByRole('dialog').filter({ hasText: `Contratar a ${nombre}` });
  await expect(dialogo.getByLabel('Fecha de ingreso')).toBeVisible();
  return dialogo;
}

/** «Contratar a …» with today as the fecha de ingreso. */
async function contratar(r: Page, nombre: string, etapaActual: string): Promise<void> {
  const dialogo = await abrirContratar(r, nombre, etapaActual);
  await fill(dialogo.getByLabel('Fecha de ingreso'), hoy());
}

test('HU-R8 · Contratar', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'Mónica mueve a Juan a Contratado: el diálogo nombra los documentos que faltan y los que nadie ha revisado, pero deja contratar');
  await perfil(r, JUAN);
  const dialogo = await abrirContratar(r, JUAN.prosa, 'Apto');
  await expect(dialogo).toContainText(/Faltan \d+ documentos? obligatorios?: /);
  await expect(dialogo).toContainText(/Sin revisar: .*Comprobante de domicilio/);

  await paso(r, 'La fecha de ingreso es obligatoria: sin ella no la deja contratar');
  await click(dialogo.getByRole('button', { name: 'Marcar como contratado' }));
  await expect(dialogo.getByText('Indica la fecha de ingreso.')).toBeVisible();

  await paso(r, 'Con la fecha de ingreso (hoy) → «1 de 2 cubiertas»');
  await fill(dialogo.getByLabel('Fecha de ingreso'), hoy());
  await click(dialogo.getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(r, '1 de 2 cubiertas');
  await expect(r.getByRole('button', { name: /Nómina|empleado/i })).toHaveCount(0);
  await nota(r, 'No hay botón para pasarlo a Nómina: su proceso termina aquí (es empleado del cliente)');

  const phone = await celularDeJuan(demo);
  await paso(phone, 'En su celular, Juan ve «¡Felicidades! La empresa te contrató…» y su fecha de ingreso');
  const tab = phone.getByRole('tab', { name: 'Mi avance', exact: true });
  await click(tab);
  // The tab is a route: a reload before it opens would come back to the previous one.
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await phone.reload();
  await expect(phone.getByText('¡Felicidades! La empresa te contrató.')).toBeVisible();
  await expect(phone.getByText('Fecha de ingreso')).toBeVisible();
  await expect(phone.locator('.tracker li.done')).toHaveCount(5);
  await correo(demo, JUAN.correo, '¡Felicidades! La empresa te contrató');
  await nota(phone, 'Todos los pasos quedan completos, y le llegó el correo con su fecha de ingreso ✓');

  await preparado(r, `Ana también se postuló a ${VACANTE_CUMBRES}, con ${LAURA.nombre}`, async () => {
    const owner = await as('edgar@demo.test');
    const candidatos = (await owner('GET', '/v1/candidates')) as { personId: string; fullName: string; openingName: string }[];
    const ana = candidatos.find((c) => c.fullName === ANA.nombre)!;
    if (candidatos.some((c) => c.fullName === ANA.nombre && c.openingName.startsWith(VACANTE_CUMBRES))) return;
    const cumbres = ((await owner('GET', '/v1/openings')) as { id: string; displayName: string }[]).find((o) => o.displayName.startsWith(VACANTE_CUMBRES))!;
    await owner('POST', '/v1/candidates', { personId: ana.personId, person: null, jobOpeningId: cumbres.id, source: 'facebook', offeredSalary: '11200.00', comments: null, capturedAt: null });
  });

  await paso(r, 'El perfil de Ana muestra «Otras postulaciones»: también está en proceso con Laura (en una vacante que no es de Mónica)');
  await perfil(r, ANA);
  await actualizar(r);
  const otras = r.locator('section').filter({ has: r.getByRole('heading', { name: 'Otras postulaciones' }) }).first();
  await expect(otras).toContainText('Otra vacante');
  await expect(otras).toContainText(LAURA.nombre);
  await nota(r, 'Mónica ve la etapa y la reclutadora, no el nombre de una vacante ajena ni sus notas');

  await paso(r, 'Al contratarla, el diálogo ofrece cerrar esa otra postulación (Descartado · Contratado en otra vacante); Laura recibe un aviso');
  await contratar(r, ANA.prosa, 'Apto');
  const dialogoAna = r.getByRole('dialog').filter({ hasText: `Contratar a ${ANA.prosa}` });
  await expect(dialogoAna).toContainText(LAURA.nombre);
  await marcar(dialogoAna.getByRole('checkbox', { name: /Cerrar esa postulación/ }));

  await paso(r, 'Con la segunda contratada, la vacante queda Cubierta');
  await click(dialogoAna.getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(r, '2 de 2 cubiertas');
});

test('HU-R10 · Confirmar el ingreso (¿Se presentó?)', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'Llegó la fecha de ingreso de Juan: su perfil pregunta «¿Se presentó a su ingreso?»');
  await perfil(r, JUAN, true);
  const pregunta = r.getByRole('group', { name: '¿Se presentó?' });
  await expect(pregunta).toContainText('¿Se presentó a su ingreso?');
  await nota(r, 'Desde el día siguiente también aparece primero en «Mi día» y en la campana, hasta que alguien lo registre');

  await paso(r, '«Ingreso confirmado» (si no se presentó, la plaza vuelve a quedar en proceso y el cliente lo sabe)');
  await click(pregunta.getByRole('button', { name: 'Ingreso confirmado' }));
  await aviso(r, 'Ingreso confirmado.');
  await expect(r.getByText(/Ingreso confirmado el/)).toBeVisible();
});

test('HU-K5 · Ver la vacante cubierta (Cliente)', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Tras las dos contrataciones, el cliente ve la vacante Cubierta, 2 de 2');
  if (!k.url().endsWith('/vacantes')) await click(k.getByRole('link', { name: 'Mis vacantes' }).first());
  // A reload before the list opens would come back to the vacancy.
  await k.waitForURL('**/vacantes');
  await k.reload();
  const tarjeta = k.locator('a.card').filter({ hasText: VACANTE.puesto });
  await expect(tarjeta).toContainText('Cubierta');
  await expect(tarjeta).toContainText('2 de 2 contratados');

  await paso(k, 'Cada contratado muestra su fecha de ingreso; Ana, que no autorizó compartir sus datos, solo con sus iniciales');
  await click(tarjeta);
  const juan = k.locator('.candidate').filter({ hasText: JUAN.prosa });
  await expect(juan).toContainText('Fecha de ingreso');
  await expect(juan).not.toContainText('Entrevista:');
  const ana = k.locator('.candidate').filter({ hasText: 'Pendiente de autorización del candidato' });
  await expect(ana).toContainText('Fecha de ingreso');
  await expect(k.getByText(ANA.prosa)).toHaveCount(0);
});

test('HU-A10 · Cerrar la vacante y medir resultados', async ({ page, demo }) => {
  await presentador(page);

  await paso(page, 'La vacante quedó Cubierta, con su fecha en «Datos de la vacante»');
  await menu(page, 'Vacantes');
  await click(page.locator('tr').filter({ hasText: VACANTE.puesto }).first());
  await expect(page.getByText('Cubierta').first()).toBeVisible();
  await pestana(page, 'Datos de la vacante');
  await expect(page.getByText('Fecha cubierta')).toBeVisible();

  await paso(page, 'Pedro sigue en proceso: Más → «Cerrar a los demás» lo pasa a Descartado («Vacante cubierta») y le escribe');
  await click(page.getByRole('button', { name: 'Más acciones' }));
  await click(page.getByRole('menuitem', { name: /Cerrar a los demás \(1\)/ }));
  const confirmacion = page.getByRole('dialog').filter({ hasText: '¿Cerrar a los demás candidatos?' });
  await expect(confirmacion).toContainText('sin el motivo');
  await click(confirmacion.getByRole('button', { name: 'Cerrar a los demás' }));
  await aviso(page, 'Se cerró 1 postulación. Se envió 1 correo de cierre.');
  const cierre = await correo(demo, PEDRO.correo, 'Gracias por tu interés');
  expect(cierre.texto).not.toContain('Vacante cubierta');
  await nota(page, 'Pedro recibe «Gracias por tu interés», sin el motivo; como aceptó la bolsa de talento, se lo dice ✓');

  await presentador(page);
  await paso(page, 'Reclutamiento → Reportes → Rendimiento por reclutador: capturados, presentados (Apto), contratados y conversión');
  await menu(page, 'Reportes');
  await click(page.getByRole('navigation', { name: 'Reportes' }).getByRole('button', { name: 'Rendimiento por reclutador' }));
  await expect(page.getByRole('main').getByText(MONICA.nombre).first()).toBeVisible();
  for (const columna of ['Capturados', 'Presentados (Apto)', 'Contratados', 'Conversión']) {
    await expect(page.getByRole('columnheader', { name: columna, exact: true }).first()).toBeVisible();
  }
  await nota(page, 'La conversión es contratados entre presentados: un capturado que nunca llegó a Apto no la baja');

  await paso(page, 'Resumen de reclutamiento cuenta vacantes y candidatos; Exportar Excel genera el archivo');
  await click(page.getByRole('navigation', { name: 'Reportes' }).getByRole('button', { name: 'Resumen de reclutamiento' }));
  const descarga = page.waitForEvent('download');
  await click(page.getByRole('button', { name: 'Exportar Excel' }));
  await aviso(page, /generado/);
  expect((await descarga).suggestedFilename()).toMatch(/\.xlsx$/);

  await preparado(page, 'Carla Reyes es Administradora con Reclutamiento, pero sin el permiso Reportes de reclutamiento', async () => {
    const owner = await as('edgar@demo.test');
    const email = 'carla.reyes@demo.test';
    if ((await owner('GET', '/v1/users')).some((u: { email: string }) => u.email === email)) return;
    await signUp(email, 'Carla Reyes');
    await owner('POST', '/v1/users', { email, displayName: 'Carla Reyes', role: 'administrator', clientId: null, grants: [{ module: 'recruiting', clientId: null }], clientContactId: null });
  });
  const carla = await demo.ventana('sin-reportes');
  await sesion(carla, 'carla.reyes@demo.test', `${URLS.admin}/inicio`);
  await paso(carla, 'Un usuario sin el permiso Reportes de reclutamiento no ve la sección');
  const lateral = carla.locator('mat-sidenav');
  await expect(lateral.getByRole('link', { name: 'Vacantes', exact: true })).toBeVisible();
  await expect(lateral.getByRole('link', { name: 'Reportes', exact: true })).toHaveCount(0);
  await carla.context().close();
});

test('HU-A13 · Publicar el aviso de privacidad', async ({ page, demo }) => {
  await presentador(page);

  await paso(page, 'Administración → Catálogos → Avisos de privacidad, el de Clientes: la versión 1 es provisional («Faltan datos por completar»)');
  await menu(page, 'Catálogos');
  await pestana(page, 'Avisos de privacidad');
  await click(page.getByRole('radio', { name: 'Clientes' }).or(page.getByRole('button', { name: 'Clientes', exact: true })).first());
  const tab = page.getByRole('tabpanel');
  await expect(tab.getByText('Versión vigente: 1')).toBeVisible();
  await expect(tab.getByText('Faltan datos por completar')).toBeVisible();
  await expect(tab.getByRole('textbox', { name: 'Texto del aviso' })).toHaveValue(/Portal de clientes/);

  await paso(page, 'Pega el texto que revisó el abogado, con la razón social, el domicilio y el contacto de privacidad');
  const texto = tab.getByRole('textbox', { name: 'Texto del aviso' });
  const revisado = (await texto.inputValue())
    .replaceAll('[RAZÓN SOCIAL]', 'WORKFORCE SOLUTIONS DEMO SA DE CV')
    .replaceAll('[DOMICILIO COMPLETO]', 'Av. Constitución 100, Centro, 64000, Monterrey, Nuevo León')
    .replaceAll('[NOMBRE O ÁREA RESPONSABLE]', 'Área de Privacidad')
    .replaceAll('[CORREO DE PRIVACIDAD]', 'privacidad@demo.test')
    .replaceAll('[TELÉFONO DE PRIVACIDAD]', '81 1000 0000');
  await pega(texto, revisado);

  await paso(page, '«Vista previa» muestra cómo lo leerá el cliente');
  await click(tab.getByRole('button', { name: 'Vista previa' }));
  await expect(tab.getByText('WORKFORCE SOLUTIONS DEMO SA DE CV').first()).toBeVisible();

  await paso(page, '«Publicar nueva versión»: las versiones no se editan; cada cliente la acepta otra vez al entrar');
  await click(tab.getByRole('button', { name: 'Publicar nueva versión' }));
  const confirmar = page.getByRole('dialog').filter({ hasText: '¿Publicar la versión 2?' });
  await expect(confirmar).toContainText('Todos los clientes tendrán que aceptarlo de nuevo al entrar.');
  await click(confirmar.getByRole('button', { name: 'Publicar' }));
  await aviso(page, 'Versión 2 publicada');
  await expect(tab.getByText('Versión vigente: 2')).toBeVisible();
  await expect(tab.getByText('Faltan datos por completar')).toHaveCount(0);

  const k = await portalHeb(demo);
  await paso(k, 'En el portal, Gabriela ve «Cambiamos el aviso» y lo acepta de nuevo para seguir');
  await click(k.getByRole('link', { name: 'Mis vacantes' }).first());
  await expect(k.getByText('Cambiamos el aviso; léelo y acéptalo de nuevo para continuar.')).toBeVisible();
  await marcar(k.getByRole('checkbox', { name: /He leído el aviso de privacidad/ }));
  await click(k.getByRole('button', { name: 'Continuar' }));
  await expect(k.getByRole('heading', { name: 'Mis vacantes' })).toBeVisible();
});

test('HU-R9 · Reutilizar a una persona ya capturada', async ({ page }) => {
  await presentador(page);

  await paso(page, 'HEB abrió también «Cajero». Carlos Rangel ya está en el registro (postuló a DISTRIBUIDORA NORTE)');
  await menu(page, 'Vacantes');
  await click(page.locator('tr').filter({ hasText: 'Cajero' }).first());
  await expect(page.getByRole('heading', { name: /HEB – Cajero/ })).toBeVisible();

  await paso(page, 'Nuevo candidato → Buscar persona ya capturada: con 3 caracteres aparece; avisa que ya está en proceso en otra vacante');
  await pestana(page, 'Pipeline');
  await click(page.getByRole('button', { name: 'Nuevo candidato' }));
  const p = panel(page);
  await click(p.getByText('Buscar persona ya capturada'));
  await fill(p.getByRole('combobox', { name: 'Nombre, CURP o celular' }), 'Rangel');
  await click(page.getByRole('option').filter({ hasText: CARLOS.nombre }).first());
  await expect(p.getByText(`Seleccionada: ${CARLOS.nombre}`)).toBeVisible();
  await expect(p.getByText(/Ya está en proceso en DISTRIBUIDORA NORTE/)).toBeVisible();

  await paso(page, 'Fuente → Guardar: no se capturan sus datos otra vez y conserva sus documentos');
  await opcion(p.getByRole('combobox', { name: 'Fuente' }), 'Bolsa de trabajo');
  await click(p.getByRole('button', { name: 'Guardar', exact: true }));
  await aviso(page, `Se agregó a ${CARLOS.prosa}`);
  await expect(page.locator('.kanban-card').filter({ hasText: CARLOS.prosa })).toBeVisible();
});

test('HU-A12 · Corregir una contratación por error', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Ana se contrató por error con otra fecha: como Administrador, la saco de Contratado con un motivo');
  await menu(page, 'Candidatos');
  await click(page.locator('tr').filter({ hasText: ANA.nombre }).filter({ hasText: VACANTE.puesto }).first());
  await expect(page.getByRole('heading', { name: new RegExp(ANA.prosa) })).toBeVisible();
  await click(page.getByRole('button').filter({ hasText: 'Contratado' }).first());
  await click(page.getByRole('menuitem', { name: 'Mover a Apto' }));
  const dialogo = page.getByRole('dialog').filter({ hasText: `Deshacer contratación: ${ANA.prosa}` });
  await expect(dialogo).toContainText('La vacante puede volver a quedar en proceso');
  await fill(dialogo.getByLabel('Motivo'), 'Fecha de ingreso equivocada; se recaptura.');
  await click(dialogo.getByRole('button', { name: 'Mover a Apto' }));
  await aviso(page, `${ANA.prosa} → Apto`);
  await nota(page, 'Un Reclutador no puede hacerlo: su menú no ofrece salir de Contratado');

  await paso(page, 'El motivo queda en el Historial, y la vacante vuelve a En proceso');
  await pestana(page, 'Historial');
  await expect(page.getByRole('tabpanel').getByText('Fecha de ingreso equivocada')).toBeVisible();

  await paso(page, 'La recontrato con la fecha correcta: la vacante vuelve a quedar Cubierta');
  await contratar(page, ANA.prosa, 'Apto');
  await click(page.getByRole('dialog').getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(page, '2 de 2 cubiertas');
});

test('HU-A9 · Cubrir a un reclutador (Ver como reclutador)', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutadores → Mónica → Ver como reclutador: entro a su «Mi día»');
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button').filter({ hasText: MONICA.nombre }));
  await click(page.getByRole('button', { name: 'Ver como reclutador' }));
  const aviso_ = page.locator('.cover-banner');
  await expect(aviso_).toContainText(`Viendo como ${MONICA.nombre}`);
  await expect(aviso_).toContainText('lo que hagas queda registrado a tu nombre');
  await expect(page.getByRole('heading', { name: /^Mi día/ })).toContainText(MONICA.nombre);

  await paso(page, 'Recargar la página sigue en el modo cubrir: el aviso no desaparece');
  await page.reload();
  await expect(aviso_).toContainText(`Viendo como ${MONICA.nombre}`);

  await paso(page, 'Solo veo las vacantes de Mónica. La lista abre en «Activas»: con «Todos» aparece también la que ya se cubrió');
  await menu(page, 'Mis vacantes');
  await opcion(page.getByRole('combobox', { name: 'Estatus' }), 'Todos');
  await expect(page.locator('tr').filter({ hasText: VACANTE.puesto })).toBeVisible();
  await expect(page.locator('tr').filter({ hasText: OTRA_VACANTE.split(' – ')[1] })).toHaveCount(0);

  await paso(page, 'Una nota escrita en este modo dice «(cubriendo a Mónica Soto)»');
  await menu(page, 'Mis candidatos');
  await opcion(page.getByRole('combobox', { name: 'Postulaciones' }), 'Todas');
  await click(page.locator('tr').filter({ hasText: JUAN.nombre }).first());
  await click(page.locator('[aria-label="Nota"] .ProseMirror'));
  await escribe(page, `Llamé a ${HEB.contacto.nombre}: Juan ya tiene gafete para el lunes.`);
  await click(page.getByRole('button', { name: 'Guardar nota' }));
  await expect(page.locator('article.note').first()).toContainText(`(cubriendo a ${MONICA.nombre})`);

  await paso(page, 'Salir regresa a mi vista completa');
  await click(aviso_.getByRole('button', { name: 'Salir' }));
  await expect(aviso_).toHaveCount(0);
  await expect(page.locator('mat-sidenav').getByRole('link', { name: 'Clientes', exact: true })).toBeVisible();
});

test('HU-A14 · Desactivar a un reclutador y pasar su trabajo', async ({ page }) => {
  await presentador(page);

  await paso(page, `${LAURA.nombre} deja la agencia. Reclutadores → Laura → apago «Activo»`);
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button').filter({ hasText: LAURA.nombre }));
  await expect(page.getByRole('heading', { name: new RegExp(LAURA.nombre) })).toBeVisible();
  await click(page.getByRole('switch', { name: 'Activo' }));

  await paso(page, 'Como tiene trabajo en curso, pregunta quién lo recibe: «Lidera 2 vacantes y tiene … candidatos en proceso»');
  const dialogo = page.getByRole('dialog').filter({ hasText: `¿Desactivar a ${LAURA.nombre}?` });
  await expect(dialogo).toContainText(/Lidera 2 vacantes/);
  await opcion(dialogo.getByRole('combobox', { name: 'Reclutador que recibe su trabajo' }), MONICA.nombre);

  await paso(page, '«Desactivar y reasignar»: Mónica queda como líder de sus vacantes y reclutadora de sus candidatos, y recibe un aviso');
  await click(dialogo.getByRole('button', { name: 'Desactivar y reasignar' }));
  await aviso(page, `${LAURA.nombre}: inactivo; su trabajo se reasignó`);
  await nota(page, 'Los candidatos cerrados y las vacantes cubiertas siguen a nombre de Laura, como historial');

  await paso(page, 'En la ficha de Mónica, sus vacantes asignadas ya incluyen las de Laura');
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button').filter({ hasText: MONICA.nombre }));
  await expect(page.locator('tr').filter({ hasText: OTRA_VACANTE.split(' – ')[1] })).toContainText('Líder');
  await nota(page, 'Fin de la demo ✓');
});
