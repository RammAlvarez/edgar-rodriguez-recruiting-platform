/** The other roles' windows, signed in silently when a story starts there (their own logins are shown once, in a story). */
import { HEB, JUAN, MONICA } from './datos';
import { URLS, expect, sesion, type Demo, type Page } from './demo';

/** Mónica's window on the admin app (her login: HU-R1). */
export async function monica(demo: Demo): Promise<Page> {
  const page = await demo.ventana('reclutadora');
  if (!page.url().startsWith(URLS.admin)) await sesion(page, MONICA.correo, `${URLS.admin}/mis-vacantes`);
  await expect(page.locator('mat-sidenav')).toBeVisible();
  return page;
}

/** Juan's phone on the Candidatos app (his login: HU-C1). */
export async function celularDeJuan(demo: Demo): Promise<Page> {
  const phone = await demo.ventana('celular', { telefono: true });
  if (!phone.url().startsWith(URLS.candidates)) await sesion(phone, JUAN.correo, `${URLS.candidates}/postulacion`);
  return phone;
}

/** Gabriela's window on the Clientes portal (her login: HU-K1). */
export async function portalHeb(demo: Demo): Promise<Page> {
  const page = await demo.ventana('cliente');
  if (!page.url().startsWith(URLS.clients)) await sesion(page, HEB.contacto.correo, `${URLS.clients}/vacantes`);
  return page;
}
