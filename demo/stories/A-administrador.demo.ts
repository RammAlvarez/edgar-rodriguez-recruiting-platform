/** Sección A · Administrador — primer acceso y configuración (HU-A1 → A7). Snapshot «A» = the seed («base»). */
import { HEB, MONICA, VACANTE } from './datos';
import {
  PRESENTADOR, URLS, DEMO_PASSWORD, ahora, aviso, cerrarLista, cerrarTodo, click, codigoMfa, correo, expect, fill, guardarClaveMfa, marcar,
  menu, nota, opcion, panel, paso, pestana, presentador, preparado, sinSesion, test,
} from './demo';

test('HU-A1 · Entrar por primera vez y proteger la cuenta', async ({ page }) => {
  await preparado(page, 'La sesión del Administrador está cerrada', () => sinSesion(page, `${URLS.admin}/entrar`));

  await paso(page, 'La entrada dice «Workforce Solutions», el nombre de la empresa: nada de nómina');
  await expect(page.getByText('Workforce Solutions', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Workforce Solutions|Entrar/);

  await paso(page, 'Una contraseña equivocada muestra un mensaje de error en español');
  await fill(page.getByLabel('Correo'), PRESENTADOR.email);
  await fill(page.getByLabel('Contraseña'), 'no-es-esta');
  await click(page.getByRole('button', { name: 'Entrar' }));
  await expect(page.getByRole('alert')).toContainText('El correo o la contraseña no son correctos.');

  await paso(page, 'Con la contraseña correcta veo el menú lateral: Reclutamiento y Administración, sin Nómina');
  await fill(page.getByLabel('Contraseña'), DEMO_PASSWORD);
  await click(page.getByRole('button', { name: 'Entrar' }));
  const sidenav = page.locator('mat-sidenav');
  await expect(sidenav.getByText('Reclutamiento', { exact: true })).toBeVisible();
  await expect(sidenav.getByText('Administración', { exact: true })).toBeVisible();
  await expect(sidenav.getByText('Nómina', { exact: true })).toHaveCount(0);

  await paso(page, 'Mi perfil → Verificación en dos pasos → Generar código QR');
  await click(page.getByRole('button', { name: 'Cuenta' }));
  await click(page.getByRole('menuitem', { name: 'Mi perfil' }));
  await click(page.getByRole('link', { name: 'Verificación en dos pasos' }).or(page.getByRole('button', { name: 'Verificación en dos pasos' })).first());
  await click(page.getByRole('button', { name: 'Generar código QR' }));
  await expect(page.getByAltText('Código QR para tu app de autenticación')).toBeVisible();
  const clave = (await page.locator('code.key').textContent())!.trim();
  guardarClaveMfa(PRESENTADOR.email, clave);

  await paso(page, 'Escaneo el código con la app de autenticación y escribo los 6 dígitos → recibo códigos de recuperación');
  await fill(page.getByLabel('Código'), await codigoMfa(PRESENTADOR.email));
  await click(page.getByRole('button', { name: 'Activar' }));
  await expect(page.locator('ul.codes li').first()).toBeVisible();
  await click(page.getByRole('button', { name: 'Ya los guardé' }));

  await paso(page, 'Al cerrar sesión y volver a entrar, me pide el código');
  await click(page.getByRole('button', { name: 'Cuenta' }));
  await click(page.getByRole('menuitem', { name: 'Cerrar sesión' }));
  await fill(page.getByLabel('Correo'), PRESENTADOR.email);
  await fill(page.getByLabel('Contraseña'), DEMO_PASSWORD);
  await click(page.getByRole('button', { name: 'Entrar' }));
  await expect(page.getByRole('heading', { name: 'Verificación en dos pasos' })).toBeVisible();
  await fill(page.getByLabel('Código'), await codigoMfa(PRESENTADOR.email));
  await click(page.getByRole('button', { name: 'Continuar' }));
  await expect(sidenav).toBeVisible();
});

test('HU-A11 · Revisar el Inicio', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Inicio: vacantes abiertas, candidatos en proceso y contratados del mes, de un vistazo');
  await menu(page, 'Inicio');
  const kpis = page.locator('.kpis');
  await expect(kpis.getByText('Vacantes abiertas')).toBeVisible();
  await expect(kpis.getByText(/de \d+ capturados/)).toBeVisible();
  await expect(kpis.getByText('Contratados del mes')).toBeVisible();
  await expect(kpis.getByText(/Empleados activos|Prenómina/)).toHaveCount(0);

  await paso(page, 'Cada tarjeta y cada fila es un enlace: «Vacantes por cubrir» abre la vacante');
  const fila = page.locator('a.row').filter({ hasText: 'por cubrir' }).first();
  const nombre = (await fila.locator('.grow').textContent())!.trim();
  await click(fila);
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible();
});

test('HU-A2 · Ajustar catálogos', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Administración → Catálogos → Prestaciones: agrego «Bono de asistencia»');
  await menu(page, 'Catálogos');
  await pestana(page, 'Prestaciones');
  await click(page.getByRole('button', { name: 'Agregar' }));
  await fill(panel(page).getByLabel('Nombre'), 'Bono de asistencia');
  await click(panel(page).getByRole('button', { name: 'Guardar' }));
  await aviso(page, 'Catálogo actualizado');
  await expect(page.getByRole('tabpanel').getByText('Bono de asistencia', { exact: true })).toBeVisible();

  await paso(page, 'Agregarla otra vez muestra «Ya existe una prestación con ese nombre.»');
  await click(page.getByRole('button', { name: 'Agregar' }));
  await fill(panel(page).getByLabel('Nombre'), 'Bono de asistencia');
  await click(panel(page).getByRole('button', { name: 'Guardar' }));
  await expect(panel(page).getByText('Ya existe una prestación con ese nombre.')).toBeVisible();
  await click(panel(page).getByRole('button', { name: 'Cancelar' }));
  const descartar = page.getByRole('button', { name: 'Descartar' });
  if (await descartar.isVisible()) await click(descartar);

  await paso(page, 'Reviso los Tipos de documento');
  await pestana(page, 'Tipos de documento');
  await expect(page.getByRole('tabpanel').getByText('Identificación oficial (INE/IFE)')).toBeVisible();

  await paso(page, 'Y la plantilla «Candidato — estándar»: INE, CURP, comprobante de domicilio…');
  await pestana(page, 'Plantillas de documentos');
  await click(page.getByRole('tabpanel').getByText('Candidato — estándar'));
  await expect(panel(page).getByRole('heading', { name: 'Editar plantilla' })).toBeVisible();
  await paso(page, 'Cierro la plantilla sin cambios');
  await click(panel(page).getByRole('button', { name: 'Cancelar' }));

  await paso(page, 'Los motivos también son catálogos: No apto, Descartado, rechazo de documento y «No me interesa» del cliente');
  await pestana(page, 'Motivos de No apto');
  await expect(page.getByRole('tabpanel').getByText('No cumple el perfil')).toBeVisible();
  await nota(page, 'Los reclutadores los eligen de una lista; «Otro» pide escribirlo. El aviso de privacidad también está aquí (HU-A13)');
});

test('HU-A3 · Dar de alta un cliente', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutamiento → Clientes → Nuevo cliente: no me pregunta si es de reclutamiento o nómina');
  await menu(page, 'Clientes');
  await click(page.getByRole('button', { name: 'Nuevo cliente' }));
  await fill(panel(page).getByLabel('Nombre corto'), HEB.nombreCorto);
  await fill(panel(page).getByLabel('Razón social'), HEB.razonSocial);
  await fill(panel(page).getByLabel('RFC'), HEB.rfc);
  await fill(panel(page).getByLabel('Contacto principal'), HEB.contacto.nombre);
  await fill(panel(page).getByLabel('Correo'), HEB.contacto.correo);
  await fill(panel(page).getByLabel('Celular'), HEB.contacto.celular);

  await paso(page, 'Guardar → «Cliente creado»');
  await click(panel(page).getByRole('button', { name: 'Guardar' }));
  await aviso(page, 'Cliente creado');
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${HEB.nombreCorto} `) })).toBeVisible();

  await paso(page, 'Pestaña Sitios → Nuevo sitio con zona y código postal');
  await pestana(page, 'Sitios');
  await click(page.getByRole('button', { name: 'Nuevo sitio' }));
  await fill(panel(page).getByLabel('Nombre'), HEB.sitio.nombre);
  await opcion(panel(page).getByRole('combobox', { name: 'Zona' }), HEB.sitio.zona);
  await fill(panel(page).getByLabel('Código postal'), HEB.sitio.cp);
  await click(panel(page).getByRole('button', { name: 'Guardar sitio' }));
  await aviso(page, 'Sitio guardado');

  await paso(page, 'El contacto principal se creó junto con el cliente: la pestaña Contactos ya lo muestra');
  await pestana(page, 'Contactos');
  await expect(page.getByRole('tabpanel').getByText(HEB.contacto.nombre)).toBeVisible();
});

test('HU-A4 · Invitar al contacto del cliente al portal', async ({ page, demo }) => {
  await presentador(page);
  if (!/\/clientes\/./.test(page.url())) {
    await menu(page, 'Clientes');
    await click(page.getByText(HEB.nombreCorto, { exact: true }).first());
  }
  await pestana(page, 'Contactos');
  const since = ahora();

  await paso(page, 'En el contacto, Invitar al portal');
  const fila = page.getByRole('tabpanel').locator('.list-row').filter({ hasText: HEB.contacto.nombre });
  await click(fila.getByRole('button', { name: 'Invitar al portal' }));
  await click(page.getByRole('button', { name: 'Enviar invitación' }));
  await aviso(page, `Invitación enviada a ${HEB.contacto.correo}`);
  await expect(fila.getByText('Con acceso al portal')).toBeVisible();

  await paso(page, 'El contacto aparece como usuario Cliente en Administración → Usuarios, ligado a HEB');
  await menu(page, 'Usuarios');
  const usuario = page.locator('tr').filter({ hasText: HEB.contacto.correo });
  await expect(usuario).toContainText('Cliente');
  await expect(usuario).toContainText(HEB.nombreCorto);

  await paso(page, 'Le llega el correo «Tu acceso al Portal de clientes», con el aviso de privacidad simplificado; no menciona nómina');
  const mail = await correo(demo, HEB.contacto.correo, 'Portal de clientes', since);
  expect(mail.texto.toLowerCase()).not.toContain('nómina');
  expect(mail.texto).toContain('Aviso de privacidad');
  await paso(page, 'De vuelta en la App Administración');
});

test('HU-A5 · Invitar a un reclutador', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutamiento → Reclutadores → Invitar reclutador: el rol ya es Reclutador; capturo su celular');
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button', { name: 'Invitar reclutador' }));
  await expect(panel(page).getByRole('heading', { name: 'Invitar reclutador' })).toBeVisible();
  await fill(panel(page).getByLabel('Nombre'), MONICA.nombre);
  await fill(panel(page).getByLabel('Correo'), MONICA.correo);
  await fill(panel(page).getByLabel('Celular'), MONICA.celular);
  await nota(page, 'El celular lo verán el cliente (Responsable) y el candidato (Te acompaña)');
  await click(panel(page).getByRole('button', { name: 'Enviar invitación' }));
  await aviso(page, `Invitación enviada a ${MONICA.correo}`);
  await expect(page.getByRole('button').filter({ hasText: MONICA.nombre })).toBeVisible();

  await paso(page, 'Administración → Usuarios: la verificación en dos pasos de cada quien se lee en español');
  await menu(page, 'Usuarios');
  const fila = page.locator('tr').filter({ hasText: MONICA.correo });
  await expect(fila).toContainText('No activada');
  await expect(page.locator('tr').filter({ hasText: 'demo@demo.test' })).toContainText('Activa');
});

test('HU-A6 · Crear una vacante', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutamiento → Vacantes → Nueva vacante: la capturo tal como la pide el cliente');
  await menu(page, 'Vacantes');
  await click(page.getByRole('button', { name: 'Nueva vacante' }));
  const p = panel(page);
  await opcion(p.getByRole('combobox', { name: 'Cliente' }), HEB.nombreCorto);
  await opcion(p.getByRole('combobox', { name: 'Zona (municipio)' }), HEB.sitio.zona);
  await fill(p.getByRole('combobox', { name: 'Puesto' }), VACANTE.puesto);
  const sugerencia = page.getByRole('option', { name: VACANTE.puesto, exact: true });
  if (await sugerencia.isVisible()) await sugerencia.click();
  await fill(p.getByLabel('Vacantes solicitadas'), VACANTE.solicitadas);
  await fill(p.getByLabel('Sueldo mensual'), VACANTE.sueldo);

  await paso(page, 'Prestaciones (incluida «Bono de asistencia»), horario y banco de pago');
  await opcion(p.getByRole('combobox', { name: 'Prestaciones' }), 'Bono de asistencia');
  await cerrarLista(page);
  await fill(p.getByLabel('Horario'), VACANTE.horario);
  await opcion(p.getByRole('combobox', { name: 'Banco de pago' }), 'BBVA');
  await cerrarLista(page);

  await paso(page, 'Sexo, edad y documentos requeridos');
  await opcion(p.getByRole('combobox', { name: 'Sexo' }), 'Indistinto');
  await fill(p.getByLabel('Edad'), VACANTE.edad);
  await opcion(p.getByRole('combobox', { name: 'Documentos requeridos' }), 'Candidato — estándar');

  await paso(page, 'Marco «Visible en el portal del cliente» y guardo → «Vacante creada», estatus Abierta');
  await marcar(p.getByRole('switch', { name: 'Visible en el portal del cliente' }));
  await click(p.getByRole('button', { name: 'Guardar' }));
  await aviso(page, 'Vacante creada');
  await expect(page.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
  await expect(page.getByText('Abierta').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: VACANTE.nombre })).toContainText('Visible para el cliente');
  await nota(page, 'El encabezado dice si el cliente la ve y cuántos usuarios tiene en el portal');

  await paso(page, 'Se llama «HEB – Auxiliar de limpieza» (nunca un código) y aparece en la pestaña Vacantes del cliente');
  await menu(page, 'Clientes');
  await click(page.getByText(HEB.nombreCorto, { exact: true }).first());
  await pestana(page, 'Vacantes');
  await expect(page.getByRole('tabpanel').getByText(VACANTE.nombre)).toBeVisible();
});

test('HU-A7 · Asignar la vacante al reclutador', async ({ page }) => {
  await presentador(page);

  await paso(page, 'Reclutadores → Mónica → Asignar vacante, como Líder');
  await menu(page, 'Reclutadores');
  await click(page.getByRole('button').filter({ hasText: MONICA.nombre }));
  await click(page.getByRole('button', { name: 'Asignar vacante' }));
  await click(panel(page).getByText('Líder', { exact: true }));
  await click(panel(page).getByRole('checkbox', { name: VACANTE.nombre }));
  await click(panel(page).getByRole('button', { name: /^Asignar \(1\)/ }));
  await aviso(page, '1 vacante asignada');

  await paso(page, 'La vacante aparece en Vacantes asignadas; el menú ⋮ de la fila tiene «Quitar de la vacante»');
  const asignada = page.locator('tr').filter({ hasText: VACANTE.nombre });
  await expect(asignada).toContainText('Líder');
  // PLAN D156 (UX inspection A12): the row's actions are in a menu.
  await click(asignada.getByRole('button', { name: /^Acciones de / }));
  await expect(page.getByRole('menuitem', { name: 'Quitar de la vacante' })).toBeVisible();
  await page.keyboard.press('Escape');

  await paso(page, 'La actividad de la vacante registra la asignación (Mónica la verá en su campana: HU-R2)');
  await menu(page, 'Vacantes');
  await click(page.locator('tr').filter({ hasText: VACANTE.puesto }).first());
  await expect(page.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
  await pestana(page, 'Actividad');
  await expect(page.getByRole('tabpanel').getByText(MONICA.nombre).first()).toBeVisible();
  await cerrarTodo(page);
});
