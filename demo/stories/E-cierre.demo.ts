/**
 * Sección E · Cierre (HU-R8 contratar → C4 «¡Felicidades!» → K5 → A10 reportes; HU-A9 «Ver como reclutador» como extra).
 * Snapshot «E» = after section D (Juan in Apto, Ana in Nuevo, the client's comment answered).
 */
import { as, signUp } from '../lib/api.mjs';
import { ANA, CARLOS, HEB, JUAN, MONICA, OTRA_VACANTE, VACANTE } from './datos';
import {
  URLS, aviso, click, correo, escribe, expect, fill, menu, nota, opcion, panel, paso, pestana, presentador, preparado, sesion, test, type Page,
} from './demo';
import { celularDeJuan, monica, portalHeb } from './roles';

const actualizar = (page: Page) => click(page.getByRole('button', { name: 'Actualizar' }).first());

/** A candidate's profile in Mónica's window, from «Mis candidatos». */
async function perfil(r: Page, persona: { nombre: string; prosa: string }): Promise<void> {
  if ((await r.getByRole('heading', { name: new RegExp(persona.prosa) }).count()) > 0) return;
  await menu(r, 'Mis candidatos');
  await click(r.locator('tr').filter({ hasText: persona.nombre }).first());
  await expect(r.getByRole('heading', { name: new RegExp(persona.prosa) })).toBeVisible();
}

/** Today as yyyy-MM-dd in the presenter's machine (the demo runs in Monterrey). */
function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** «Mover a Contratado» from the profile's stage button; the fecha de ingreso starts empty (PLAN D150), so the story fills today. */
async function contratar(r: Page, nombre: string, etapaActual: string): Promise<void> {
  await click(r.getByRole('button').filter({ hasText: etapaActual }).first());
  await click(r.getByRole('menuitem', { name: 'Mover a Contratado' }));
  const dialogo = r.getByRole('dialog').filter({ hasText: `Contratar a ${nombre}` });
  await expect(dialogo.getByLabel('Fecha de ingreso')).toBeVisible();
  await fill(dialogo.getByLabel('Fecha de ingreso'), hoy());
}

test('HU-R8 · Contratar', async ({ demo }) => {
  const r = await monica(demo);

  await paso(r, 'Mónica mueve a Juan a Contratado: el diálogo nombra los documentos que faltan y los que nadie ha revisado, pero deja contratar');
  await perfil(r, JUAN);
  await contratar(r, JUAN.prosa, 'Apto');
  const dialogo = r.getByRole('dialog').filter({ hasText: `Contratar a ${JUAN.prosa}` });
  await expect(dialogo).toContainText(/Faltan \d+ documentos? obligatorios?: /);
  await expect(dialogo).toContainText(/Sin revisar: .*Comprobante de domicilio/);

  await paso(r, 'Con la fecha de ingreso → «1 de 2 cubiertas»');
  await click(dialogo.getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(r, '1 de 2 cubiertas');

  await paso(r, 'El contratado no tiene botón para pasarlo a Nómina: su proceso termina aquí (es empleado del cliente)');
  await expect(r.getByRole('button', { name: /Nómina|empleado/i })).toHaveCount(0);

  const phone = await celularDeJuan(demo);
  await paso(phone, 'En su celular, Juan ve «¡Felicidades! La empresa te contrató…» y su fecha de ingreso');
  await click(phone.getByRole('tab', { name: 'Mi avance', exact: true }));
  await actualizar(phone);
  await expect(phone.getByText('¡Felicidades! La empresa te contrató.')).toBeVisible();
  await expect(phone.getByText('Fecha de ingreso')).toBeVisible();
  await expect(phone.locator('.tracker li.done')).toHaveCount(5);
  await correo(demo, JUAN.correo, '¡Felicidades! La empresa te contrató');
  await nota(phone, 'Todos los pasos quedan completos, y le llegó el correo con su fecha de ingreso ✓');

  await preparado(r, 'Ana ya pasó por Contactado, Entrevista y Apto', async () => {
    const owner = await as('edgar@demo.test');
    const ana = (await owner('GET', '/v1/candidates')).find((c: { fullName: string }) => c.fullName === ANA.nombre);
    for (const stage of ['contacted', 'interview', 'suitable']) await owner('POST', `/v1/candidates/${ana.id}/stage`, { stage, reason: null, hiredAt: null });
  });

  await paso(r, 'Con la segunda contratada, la vacante queda Cubierta');
  await perfil(r, ANA);
  await actualizar(r);
  await contratar(r, ANA.prosa, 'Apto');
  await click(r.getByRole('dialog').getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(r, '2 de 2 cubiertas');
});

test('HU-K5 · Ver la vacante cubierta (Cliente)', async ({ demo }) => {
  const k = await portalHeb(demo);
  await paso(k, 'Tras las dos contrataciones, el cliente ve la vacante Cubierta, 2 de 2');
  if (!k.url().endsWith('/vacantes')) await click(k.getByRole('link', { name: 'Mis vacantes' }).first());
  await actualizar(k);
  const tarjeta = k.locator('a.card').filter({ hasText: VACANTE.puesto });
  await expect(tarjeta).toContainText('Cubierta');
  await expect(tarjeta).toContainText('2 de 2 contratados');

  await paso(k, 'En la vacante, cada contratado muestra su fecha de ingreso, ya sin la entrevista ni el % de documentos');
  await click(tarjeta);
  const juan = k.locator('.candidate').filter({ hasText: JUAN.prosa });
  await expect(juan).toContainText('Fecha de ingreso');
  await expect(juan).not.toContainText('Documentos');
  await expect(juan).not.toContainText('Entrevista:');
});

test('HU-A10 · Cerrar la vacante y medir resultados', async ({ page, demo }) => {
  await presentador(page);

  await paso(page, 'La vacante quedó Cubierta, con fecha y días abierta');
  await menu(page, 'Vacantes');
  await click(page.locator('tr').filter({ hasText: VACANTE.puesto }).first());
  await expect(page.getByText('Cubierta').first()).toBeVisible();
  await pestana(page, 'Datos de la vacante');
  await expect(page.getByText('Fecha cubierta')).toBeVisible();

  await paso(page, 'Reclutamiento → Reportes → Rendimiento por reclutador: Mónica con presentados, aptos y contratados');
  await menu(page, 'Reportes');
  await click(page.getByRole('navigation', { name: 'Reportes' }).getByRole('button', { name: 'Rendimiento por reclutador' }));
  await expect(page.getByRole('main').getByText(MONICA.nombre).first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Contratados' }).first()).toBeVisible();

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

test('HU-R9 · Reutilizar a una persona ya capturada', async ({ page }) => {
  await presentador(page);

  await paso(page, 'HEB abrió también «Cajero». Carlos Rangel ya está en el registro (postuló a DISTRIBUIDORA NORTE)');
  await menu(page, 'Vacantes');
  await click(page.locator('tr').filter({ hasText: 'Cajero' }).first());
  await expect(page.getByRole('heading', { name: /HEB – Cajero/ })).toBeVisible();

  await paso(page, 'Nuevo candidato → Buscar persona ya capturada: con 3 caracteres aparece, con su CURP o celular');
  await pestana(page, 'Pipeline');
  await click(page.getByRole('button', { name: 'Nuevo candidato' }));
  const p = panel(page);
  await click(p.getByText('Buscar persona ya capturada'));
  await fill(p.getByRole('combobox', { name: 'Nombre, CURP o celular' }), 'Rangel');
  await click(page.getByRole('option').filter({ hasText: CARLOS.nombre }).first());
  await expect(p.getByText(`Seleccionada: ${CARLOS.nombre}`)).toBeVisible();

  await paso(page, 'Fuente → Guardar: no se capturan sus datos otra vez y conserva sus documentos');
  await opcion(p.getByRole('combobox', { name: 'Fuente' }), 'Bolsa de trabajo');
  await click(p.getByRole('button', { name: 'Guardar' }));
  await aviso(page, `Se agregó a ${CARLOS.prosa}`);
  await expect(page.locator('.kanban-card').filter({ hasText: CARLOS.prosa })).toBeVisible();
});

test('HU-A12 · Corregir una contratación por error', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Ana se contrató por error con otra fecha: como Administrador, la saco de Contratado con un motivo');
  await menu(page, 'Candidatos');
  await click(page.locator('tr').filter({ hasText: ANA.nombre }).first());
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
  await click(page.getByRole('button').filter({ hasText: 'Apto' }).first());
  await click(page.getByRole('menuitem', { name: 'Mover a Contratado' }));
  await click(page.getByRole('dialog').getByRole('button', { name: 'Marcar como contratado' }));
  await aviso(page, '2 de 2 cubiertas');
});

test('HU-A9 · Cubrir a un reclutador (Ver como reclutador)', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutadores → Mónica → Ver como reclutador');
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button').filter({ hasText: MONICA.nombre }));
  await click(page.getByRole('button', { name: 'Ver como reclutador' }));
  const aviso_ = page.locator('.cover-banner');
  await expect(aviso_).toContainText(`Viendo como ${MONICA.nombre}`);
  await expect(aviso_).toContainText('lo que hagas queda registrado a tu nombre');

  await paso(page, 'Recargar la página sigue en el modo cubrir: el aviso no desaparece');
  await page.reload();
  await expect(aviso_).toContainText(`Viendo como ${MONICA.nombre}`);

  await paso(page, 'Solo ve las vacantes y candidatos de Mónica');
  await expect(page.locator('tr').filter({ hasText: VACANTE.puesto })).toBeVisible();
  await expect(page.locator('tr').filter({ hasText: OTRA_VACANTE.split(' – ')[1] })).toHaveCount(0);

  await paso(page, 'Una nota escrita en este modo dice «(cubriendo a Mónica Soto)»');
  await menu(page, 'Mis candidatos');
  await click(page.locator('tr').filter({ hasText: JUAN.nombre }).first());
  await click(page.locator('[aria-label="Nota"] .ProseMirror'));
  await escribe(page, `Llamé a ${HEB.contacto.nombre}: Juan ya tiene gafete para el lunes.`);
  await click(page.getByRole('button', { name: 'Guardar nota' }));
  await expect(page.locator('article.note').first()).toContainText(`(cubriendo a ${MONICA.nombre})`);

  await paso(page, 'Salir regresa a su vista completa');
  await click(aviso_.getByRole('button', { name: 'Salir' }));
  await expect(aviso_).toHaveCount(0);
  await expect(page.locator('mat-sidenav').getByRole('link', { name: 'Clientes', exact: true })).toBeVisible();
  await nota(page, 'Fin de la demo ✓');
});
