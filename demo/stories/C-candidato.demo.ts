/**
 * Sección C · Candidato en el celular (HU-C1 → C4): Juan Pérez in a phone-sized window («celular»).
 * Snapshot «C» = after section B (Juan in Entrevista with an interview tomorrow; Ana in Nuevo).
 * Rejected documents (HU-C3) and the new stage (HU-C4) come back in section D; «¡Felicidades!» in section E.
 */
import { resolve } from 'node:path';
import { oobCount, waitForOobLink } from '../lib/api.mjs';
import { demoDir } from '../lib/config.mjs';
import { JUAN, MONICA, VACANTE } from './datos';
import { celularDeJuan } from './roles';
import { URLS, aviso, click, correo, expect, fill, marcar, mostrarCorreo, navega, nota, paso, test, type Page } from './demo';

const INE = resolve(demoDir, 'fixtures/ine-demo.pdf');
const COMPROBANTE = resolve(demoDir, 'fixtures/comprobante-demo.jpg');

const pestanaApp = (page: Page, nombre: string) => click(page.getByRole('tab', { name: nombre, exact: true }));

test('HU-C1 · Entrar sin contraseña', async ({ page, demo }) => {
  await paso(page, 'El correo «Tu postulación: …» lleva a Juan a la app Mi postulación');
  const mail = await correo(demo, JUAN.correo, 'Tu postulación');

  const phone = await demo.ventana('celular', { telefono: true });
  await paso(phone, 'En el celular abre el enlace, escribe su correo y pide el enlace de acceso');
  await navega(phone, mail.link ?? URLS.candidates);
  const antes = await oobCount(JUAN.correo);
  await fill(phone.getByLabel('Correo', { exact: true }), JUAN.correo);
  await click(phone.getByRole('button', { name: 'Enviar enlace' }));
  await expect(phone.getByRole('status')).toContainText('Te enviamos un enlace');

  await paso(phone, 'Le llega el enlace a su correo; con él entra, sin contraseña');
  const link = await waitForOobLink(JUAN.correo, { after: antes });
  await mostrarCorreo(demo, JUAN.correo, 'Inicia sesión en Mi postulación', `Para entrar a Mi postulación, abre este enlace:\n\n${link}\n\nSi no lo pediste, ignora este correo.`);
  await navega(phone, link);

  await paso(phone, 'La primera vez lee el aviso de privacidad: «Continuar» se activa solo al aceptar el tratamiento de sus datos');
  await expect(phone.getByText('Aviso de privacidad integral para candidatos')).toBeVisible();
  await expect(phone.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await marcar(phone.getByRole('checkbox', { name: /He leído el aviso de privacidad/ }));

  await paso(phone, 'Dos autorizaciones opcionales: que la empresa vea sus datos cuando lo seleccionen (la marca) y la bolsa de talento (no)');
  await marcar(phone.getByRole('checkbox', { name: /Autorizo que, cuando me seleccionen/ }));
  await expect(phone.getByRole('checkbox', { name: /bolsa de talento/ })).not.toBeChecked();
  await click(phone.getByRole('button', { name: 'Continuar' }));
  await expect(phone.getByRole('heading', { name: 'Mi avance' })).toBeVisible();
  await nota(phone, 'La app abre en Mi avance: lo primero que quiere ver un candidato. Las autorizaciones se cambian en Mi perfil');

  await paso(page, 'Un enlace ya usado no sirve otra vez: la app deja pedir uno nuevo con el correo');
  const viejo = await demo.ventana('correo');
  await navega(viejo, link);
  await expect(viejo.getByRole('alert').or(viejo.getByRole('button', { name: /Enviar enlace|Entrar/ })).first()).toBeVisible();
  await expect(viejo.getByLabel('Correo', { exact: true })).toBeVisible();
});

test('HU-C2 · Completar mi perfil', async ({ demo }) => {
  const phone = await celularDeJuan(demo);

  await paso(phone, 'Mi perfil: una CURP con formato inválido muestra el error en español');
  await pestanaApp(phone, 'Mi perfil');
  await fill(phone.getByLabel('CURP', { exact: true }), 'PEGJ95');
  await phone.getByLabel('RFC', { exact: true }).focus();
  await expect(phone.locator('mat-error').first()).toBeVisible();

  await paso(phone, 'Captura CURP, RFC, NSS, celular y domicilio → Guardar');
  await fill(phone.getByLabel('CURP', { exact: true }), JUAN.curp);
  await fill(phone.getByLabel('RFC', { exact: true }), JUAN.rfc);
  await fill(phone.getByLabel(/^NSS/), JUAN.nss);
  await fill(phone.getByLabel('Celular', { exact: true }), JUAN.celular);
  await fill(phone.getByLabel('Calle', { exact: true }), 'Calle Ficticia');
  await fill(phone.getByLabel('Número', { exact: true }), '123');
  await fill(phone.getByLabel('Colonia', { exact: true }), 'Centro');
  await fill(phone.getByLabel('Código postal', { exact: true }), '64000');
  await fill(phone.getByLabel('Municipio', { exact: true }), 'Monterrey');
  await fill(phone.getByLabel('Estado', { exact: true }), 'Nuevo León');
  await click(phone.getByRole('button', { name: 'Guardar', exact: true }));
  await aviso(phone, 'Tus datos se guardaron');
  await expect(phone.getByRole('heading', { name: 'Mis autorizaciones' })).toBeAttached();
  await nota(phone, 'Más abajo, «Mis autorizaciones»: puede cambiar lo que autorizó en el aviso cuando quiera');

  await paso(phone, 'No hay ninguna sección de cuenta bancaria ni menciones de nómina o pago');
  // Inside the app only: the caption itself names what must not be there.
  await expect(phone.getByRole('tabpanel').getByText(/cuenta bancaria|CLABE|nómina|pago/i)).toHaveCount(0);
});

test('HU-C3 · Subir mis documentos', async ({ demo }) => {
  const phone = await celularDeJuan(demo);

  await paso(phone, 'Mis documentos muestra los que pide la vacante');
  await pestanaApp(phone, 'Mis documentos');
  const fila = (nombre: string | RegExp) => phone.locator('.row').filter({ hasText: nombre });
  await expect(fila(/Identificación oficial/)).toBeVisible();
  await expect(fila('Comprobante de domicilio')).toBeVisible();

  await paso(phone, 'Sube la INE en PDF → En revisión');
  await fila(/Identificación oficial/).locator('input[type=file]').setInputFiles(INE);
  await aviso(phone, /entregado/);
  await expect(fila(/Identificación oficial/)).toContainText('En revisión');

  await paso(phone, 'Y el comprobante de domicilio en JPG (en el celular, con la cámara) → En revisión');
  await fila('Comprobante de domicilio').locator('input[type=file]').setInputFiles(COMPROBANTE);
  await expect(fila('Comprobante de domicilio')).toContainText('En revisión');
  await nota(phone, 'Si el reclutador rechaza uno, Juan verá «Rechazado» con el motivo (sección D)');
});

test('HU-C4 · Seguir mi postulación', async ({ demo }) => {
  const phone = await celularDeJuan(demo);

  await paso(phone, 'Mi avance: la vacante, su avance en palabras sencillas y su entrevista (fecha, hora y lugar)');
  await pestanaApp(phone, 'Mi avance');
  await expect(phone.getByRole('heading', { name: VACANTE.nombre })).toBeVisible();
  await expect(phone.getByText('Estás en la etapa de entrevista.')).toBeVisible();
  await expect(phone.getByText(/Entrevista:.*Monterrey Centro/)).toBeVisible();

  await paso(phone, 'Abajo, «Te acompaña»: el nombre, el celular y el correo de Mónica');
  await expect(phone.getByText('Te acompaña')).toBeVisible();
  await expect(phone.getByText(MONICA.nombre)).toBeVisible();
  await expect(phone.getByRole('link', { name: MONICA.celular })).toBeVisible();

  await paso(phone, 'No ve notas internas, otros candidatos ni el sueldo de otros');
  await expect(phone.getByRole('tabpanel').getByText('Llamada de primer contacto')).toHaveCount(0);
  await expect(phone.getByRole('tabpanel').getByText(/LÓPEZ|Ana López/i)).toHaveCount(0);

  await paso(phone, 'Se ve bien en un celular: las tres pestañas caben sin cortarse');
  for (const nombre of ['Mi avance', 'Mis documentos', 'Mi perfil']) {
    const tab = phone.getByRole('tab', { name: nombre, exact: true });
    const box = (await tab.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
  await nota(phone, 'Cuando su etapa cambie en la App Administración, la verá al actualizar (sección D)');
});
