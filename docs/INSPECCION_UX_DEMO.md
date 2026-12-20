# First-time-user UX inspection — Reclutamiento demo

Inspection date: 2026-12-19. Environment: the guided-demo stack (Administración :4320, Candidatos :4321, Clientes :4322),
mostly from snapshot **fin** (after the whole demo) so every screen has data, signed in as the presenter
(`demo@demo.test`, Administrador without Nómina), the recruiter (`monica.soto@demo.test`), the candidate
(`juan.perez@demo.test`, at 375 × 812) and the client contact (`gabriela.villarreal@demo.test`). Emails were read from
`demo/.state/api.log`.

Sources compared: `docs/DEMO_HISTORIAS_DE_USUARIO.md/.pdf`, `demo/GUIA_DEL_PRESENTADOR.md`, `demo/stories/*.demo.ts`.

Severity: **High** = a first-time viewer (the client) will notice it or it contradicts a story / D101; **Medium** =
confusing or awkward, worth fixing before go-live; **Low** = polish.

App texts are quoted verbatim in «».

---

## 1. Cross-cutting findings

| # | Sev | Finding | Suggestion |
|---|---|---|---|
| X1 | High | **Payroll name on every Reclutamiento entry point.** The admin sign-in card says «Plataforma de Reclutamiento y Prenómina»; the browser tab title is the same while each screen loads (`apps/admin/src/index.html`); the recruiter's and admins' invitation email subject and body say «Tu acceso a la Plataforma de Reclutamiento y Prenómina». A recruiter (who never sees Nómina) and the client's audience see "Prenómina" first. Contradicts the spirit of D101. | Use a neutral product name (e.g. «Especialistas — Plataforma» or the brand), or choose the name by the user's grants. Fix `<title>` too. |
| X2 | High | **No emails beyond three types.** Only «Tu acceso a la Plataforma…», «Tu postulación: …» and «Tu acceso al Portal de clientes» are ever sent. Nothing when a document is rejected, an interview is scheduled, the candidate becomes Apto or is hired, or the recruiter replies to the client. A first-time user expects at least the rejection and the hire to notify the candidate. | Add candidate emails for rejected document (with reason), interview scheduled, hired (with start date); a client email for a new reply. Mention it in the stories (§5). |
| X3 | Medium | **Names in ALL CAPS, surname first** everywhere («PÉREZ GARCÍA JUAN»), including the bell («PÉREZ GARCÍA JUAN subió Comprobante de domicilio») and the client portal. Reads as shouting and as a government form; the candidate's own form shows «JUAN» / «PÉREZ». | Store as captured; display «Juan Pérez García» in prose (bell, portal, headings) and keep the sortable "Apellido, Nombre" only in tables. |
| X4 | Medium | **Gendered role nouns are always masculine**: «Tu reclutador» (candidate app, for Mónica), «Reclutador líder» (portal), «como Reclutador» (email to Mónica), «Tu reclutador te dará los detalles». | Neutral wording: «Quien te acompaña», «Responsable», or pick the form from the user's profile. |
| X5 | Medium | **Icon-only controls without visible labels**: the admin rail footer (refresh, bell, account) and the candidate/client header (refresh, account). The refresh button is unexplained (users will wonder why the app needs it). | Add tooltips at least; consider removing manual refresh if data is live, or label it «Actualizar». |
| X6 | Medium | **Wide tables are cut off at ~1200 px** (Vacantes, Mis vacantes, Candidatos, Reportes): «Contratados», «Prioridad», «Estatus», «Días abierta», «Reclutador líder» are off-screen with no visible scroll cue. On a projector at 1280 px the demo hides key columns. | Fewer default columns, sticky first column, or a card list below ~1400 px. **Resuelto (2026-12-20, D143): sticky first column in Vacantes, Candidatos, Mis vacantes / Mis candidatos and Reportes.** |
| X7 | Low | Date/time formats differ: tables «19/12/2026 14:27», bell «19 dic 2026, 2:27 p.m.». | Pick one (24-h is fine for back office). **Resuelto (2026-12-20, D136): the bell uses the tables' 24-h format.** |
| X8 | Low | No SPEC / PLAN / D-number text leaks to the UI were found (grep of templates and screens). Good. | — |

---

## 2. Administración — Administrador (`demo@demo.test`)

### `/entrar`, `/verificacion`
- (High, X1) «Plataforma de Reclutamiento y Prenómina».
- (Low) Wrong password → «El correo o la contraseña no son correctos.» Good. Field stays filled; fine.
- (Low) 2FA screen: «Escribe el código de 6 dígitos de tu app de autenticación…» and hint «6 dígitos, o un código de recuperación (XXXX-XXXX)» — clear. Never shown in the demo: signing in with a recovery code, and «Cerrar sesión» on that screen.

### `/inicio`
- Not shown in any story. Cards «Vacantes abiertas», «Candidatos en proceso», «Contratados del mes», lists «Vacantes por cubrir» and «Documentos por vencer» («Ningún documento vence en los próximos 30 días.»).
- (Medium) The cards and list rows are not links: a first-time user clicks «HEB – Cajero · 1 por cubrir» and nothing happens.
- (Medium) «Candidatos en proceso 3 / 7 en total» — "7 en total" of what? Clarify «de 7 capturados».
- (Low) Client names upper-case in some places («LOGÍSTICA CUMBRES», «DISTRIBUIDORA NORTE») and not in others («HEB») — that is seed data, but nothing normalises it. **Resuelto (2026-12-20): the demo seed sends the short names as stored (upper case); the API already upper-cases every short name.**
- Suggestion: show this screen in HU-A10 or at the start of section A (it is what the owner sees every day).

### `/vacantes` (list)
- Filters «Cliente», «Estatus», «Reclutador»; no search, no date filter. **Resuelto (2026-12-20, D131): «Buscar vacante» and «Solicitada desde / Hasta».** Not shown: the filters, sorting, «Sin líder» state, «Prioridad».
- (Medium) A vacancy that was opened and covered the same day shows «Días abierta 0»; reads like a bug. Show «menos de 1 día» or hours.
- (Medium, X6) Columns cut off.

### `/vacantes/:id` (detail)
- Header actions «Asignar reclutador», «Editar», «Más» → only «Duplicar vacante». **Not shown anywhere: there is no way to cancel/close/pause a vacancy** (e.g. the client withdrew it). A first-time owner will ask. (High as a product gap; see §5.)
- (Medium) Stat cards wrap so that «Sueldo mensual $ 9,800.00 MXN» sits alone on a second row with the amount broken over two lines.
- (Medium) The Kanban has 7 columns; at 1200 px «Apto», «No apto», «Contratado», «Descartado» are off-screen, and «Datos de la vacante» is below the board. The demo's key moments (Apto, Contratado) happen in the hidden part. **Resuelto (2026-12-20, D143): five open columns and a collapsed «Cerrados» (No apto + Descartado) fit 1280 px; «Datos de la vacante» is its own tab, so the board comes first.**
- (High, D101) «Banco de pago» («BBVA») in «Datos de la vacante» and in the form with hint «Bancos con los que paga el cliente». A recruiting vacancy for a client's own employee should not carry a payroll bank. If the owner wants it (card-delivery logistics), rename to something recruiting-specific and explain why.
- (Medium) «Sexo / Edad (interno)» — good that it says internal; «Experiencia 0 años · —» should read «Sin requisito».
- Tab «Documentos requeridos» lists optional documents first and mandatory last; reverse it. Each row has a generic «description» icon.
- Tab «Comentarios del cliente»: comments are vacancy-level only, so the client cannot refer to a specific candidate except by name in free text. The reply box has «Visible para el cliente»: a first-time user doesn't know what the alternative is (an internal comment in the client thread?). Make it explicit: «Respuesta al cliente» vs «Nota interna».
- Tab «Actividad» records status changes and assignment, but **not individual hires or stage moves** (those are only on each candidate). Acceptable, but the owner may expect «Juan Pérez contratado». **Resuelto (2026-12-20, D133): «Juan Pérez García contratado» and «Contratación deshecha: …».**
- Edit form («Editar vacante»): a *Cubierta* vacancy can still be fully edited, including «Vacantes solicitadas». The hint «Para quitar al líder usa «Quitar» en Asignar reclutador» is a workaround explained in text (Low). **Resuelto (2026-12-20, D133): «Sin líder» in the field.** «Documentos requeridos: Candidato — estándar» exposes a template name (fine for admins).
- Not shown in the demo: «Duplicar vacante», «Prioridad», «Nivel de estudios», «Años de experiencia», «Observaciones», «Otras prestaciones», «Fecha de solicitud».

### `/candidatos` (list) and «Nuevo candidato»
- Columns include «Apto» with values «Sí», «No» and «—»: three states for a yes/no column are confusing (what is «—» vs «No»?).
- «Días de proceso 0» for hired candidates (same-day seed) — same issue as «Días abierta».
- (Medium) «Nuevo candidato» panel: «Persona · Buscar en el registro / Crear nueva persona». «Registro» is internal jargon (the people registry). Use «Buscar si ya está capturado» / «Persona nueva». The search hint «Escribe al menos 3 letras» while the label says «Nombre, CURP o celular» (digits are not letters).
- The demo never shows «Buscar en el registro» (reusing a person for a second vacancy), which is the main benefit of the shared registry.

### `/candidatos/:id` (profile)
- (Medium) «Datos personales» column is too narrow: the email and the CURP break mid-word («juan.perez@dem / o.test», «PEGJ950312HNL / RRN05»).
- (High) **NSS captured by the candidate is not shown** in «Datos personales» (CURP, RFC and birth date are). HU-R6 says the profile shows "los datos que capturó el candidato". Meanwhile the checklist still asks for «Número de Seguro Social (IMSS)» as a pending mandatory document — the candidate typed the NSS and is still told it is missing. Either show the NSS and treat the typed value as enough, or explain that the IMSS document is the official proof. **Resuelto (2026-12-20, D125/D139): the CURP and NSS rows say the typed value does not replace the official document.**
- (High) **A hired candidate can be moved back to any stage**: the stage button «Contratado ▾» offers «Mover a Nuevo», «Mover a Contactado»… «Mover a Descartado», and that would silently reopen a covered vacancy. Ask for confirmation and a reason, or lock Contratado (admin-only "Deshacer contratación").
- (Medium) The interview stays «Pendiente» after the hire (and the client portal still shows «Entrevista: 20/12/2026 10:00»). There is no visible way to mark an interview «Realizada / No asistió».
- (Medium) «Reenviar invitación a Mi postulación» is shown for a hired candidate and placed inside «Datos personales» as a text link; move it to an actions menu.
- (Low) Notes editor toolbar exposes «H1 H2 H3»: technical; use «Título / Subtítulo». The note attribution «Administrador Demo (cubriendo a Mónica Soto)» is good.
- Edit panel «Datos personales» has «Extranjero», «Estado de nacimiento», split address fields — the candidate app does not have «Extranjero»; keep the two forms aligned. **Resuelto (2026-12-20, D136): «Soy extranjero(a)» in «Mi perfil».**
- Document actions «Validar / Rechazar / Reemplazar / Subir» per row and a «visibility» (view) icon without a label.

### `/reclutadores`, `/reclutadores/:id`
- Cards show «Presentados», «Contratados», «Conversión»; the report page calls the same idea «efectividad» and «% conversión». Pick one word.
- (Medium) «Invitar reclutador» opens the generic «Invitar usuario» panel with «Rol» editable (Administrador / Reclutador / Cliente). From this screen the role should be fixed to Reclutador.
- (Medium) The recruiter has no phone anywhere in the profile or user form, yet HU-K2 promises the client «reclutador líder (nombre y teléfono)» and HU-C4 «el contacto de mi reclutador». Today the portal shows only the name, and the candidate app only the email.
- «Asignar vacante a Mónica Soto» dialog: «Apoyo / Líder» toggle and a list; the button reads «Asignar (0)» until something is selected (OK). Assigning as Líder a vacancy that already has «Laura Treviño» as leader does not warn that Laura will be replaced (verify).
- «Ver como reclutador» — shown only as an "extra" at the very end of the demo.

### `/clientes`, `/clientes/:id`
- List columns «Días promedio» shows «—» or «0».
- Contacts tab: «Gabriela Villarreal · Principal · Contacto principal · …» — "principal" twice.
- (Medium) «Sitios» are captured (HU-A3) but **a vacancy has no site field**, only «Zona (municipio)». A first-time user asks what the site is for. Either link a vacancy to a site or explain sites (interview address, portal).
- «Editar cliente» hint «Como lo llamas a diario: ECOVIA, HEB» — «ECOVIA» may be a real company name; use invented examples.
- Not shown: «Editar cliente», «Activo» toggle (deactivating a client), editing/removing a contact, revoking portal access.

### `/reportes`
- Six reports; the demo shows two («Rendimiento por reclutador», «Resumen de reclutamiento»). Never shown: «Vacantes abiertas y envejecimiento», «Embudo por etapa», «Fuentes de reclutamiento», «Vacantes por cliente», the period chips «Este mes / Trimestre / Año en curso», and «Exportar PDF».
- (Medium) In «Rendimiento por reclutador» the first column header is «Vacante» but the group rows hold the recruiter («Laura Treviño · 2 vacantes asignadas · 0 cubiertas · 0 % efectividad · — días promedio»). Add a «Reclutador» column or a proper group header.
- (Low) «0.0 días promedio» — show «0 días» or «menos de 1 día».
- Report table also cut off at the right (X6).

### `/usuarios`
- (Medium) Column header «MFA» — English acronym. Use «Verificación en dos pasos» or «2 pasos».
- (High) The MFA column shows the same «remove_moderator» icon (a crossed shield) for **every** user, including `demo@demo.test` whose two-step verification is active (`/verificacion` says «Está activa»). No tooltip or label. The owner will think nobody is protected.
- «Último acceso» shows «Invitación pendiente» for users who never signed in — mixing a status into a date column. **Resuelto (2026-12-20, D139): «—» there; «Invitación pendiente» in «Estatus».**
- Edit panel: «Reenviar invitación» is offered for a user whose invitation was already accepted («Invitación aceptada · el correo no se puede cambiar»).
- (High, D101) «Invitar usuario» as Administrador shows **«Permisos delegados»** (jargon) with **«Prenómina», «Asistencia», «Incidencias», «Personal», «Archivos de pago», «Solicitud de tarjetas»** to an admin who has no payroll access. A recruiting-only admin can see (and possibly grant?) payroll permissions. Show only the permissions the inviter holds; rename to «Permisos».
- After switching the role to Administrador, «Este campo es obligatorio.» appears under «Nombre» before the user typed anything. **Resuelto (2026-12-20, D139): Nombre and Correo speak only once typed in or saved.**

### `/catalogos`
- Tabs: «Zonas», «Puestos», «Niveles de estudio», «Prestaciones», «Bancos», «Tipos de documento», «Días festivos», «Plantillas de documentos». The tab bar scrolls at 1200 px (last tabs hidden behind an arrow).
- (High, D101) **Payroll catalogs visible to a recruiting-only admin**: «Bancos» with «Clave SPEI», «Alta masiva», «Pagos masivos»; «Días festivos» with «Descanso obligatorio» and «Agregar festivos de ley 2026»; «Plantillas de documentos» lists «Empleado — expediente / Empleados»; «Tipos de documento» includes «CUENTA_BANCO · Estado de cuenta o carátula CLABE»; «Prestaciones» includes «IMSS». Gate these by the payroll grants.
- (Medium) «Tipos de documento» shows a «Clave» column with internal codes («ACTA_NAC», «CUENTA_BANCO»). Hide or make it read-only/secondary. **Resuelto (2026-12-20, D135): the column is gone (the clave stays in the form); «Se pide a» instead.**
- (Low) «Por omisión» (Prestaciones, Plantillas) is a calque; es-MX: «Predeterminada».
- (Low) «Municipio / zona» list starts at «Abasolo», paginated 15 per page; add a search box. **Resuelto (2026-12-20, D135): «Buscar zona».**

### Account, bell, profile
- Welcome notification: «Revisa tu perfil en Mi cuenta.» but the menu item is «Mi perfil» and the button's label is «Cuenta». Use one name.
- `/perfil`: «Nombre», «Correo», «Rol», «Apariencia», «Seguridad». No phone, no password change. The appearance hint «Claro es el predeterminado. Automático sigue el tema de tu dispositivo. Se guarda en este navegador.» is more than a user needs. **Resuelto (2026-12-20, D138): «Cambiar contraseña» emails the «Define tu contraseña» link.**
- Notifications are not obviously clickable; «Marcar todas como leídas» exists. Unknown whether a click opens the candidate (verify).

---

## 3. Administración — Reclutador (`monica.soto@demo.test`)

- Menu: «Mis vacantes», «Mis candidatos». No «Inicio»: the recruiter starts on a bare table. A small «Mi día» summary (interviews today, documents to review, candidates without movement) would match HU-R2 «qué hay pendiente».
- `/mis-vacantes`: no column for «Mi rol» (líder / apoyo); HU-R2 says the list shows where she is leader **or support**.
- Typing `/clientes` silently redirects to «Mis vacantes» with no message (fine for security; a short «No tienes acceso a esa sección» toast would help). **Resuelto (2026-12-20, D137).**
- Vacancy detail as recruiter also shows «Banco de pago» (D101, see §2).
- Bell: «PÉREZ GARCÍA JUAN subió Comprobante de domicilio» appears twice (upload, then re-upload after rejection) with no hint that the second is a resubmission. Say «volvió a subir … (antes rechazado)».
- No notification for: the client's new comment (HU-R7 — the recruiter only finds it by opening the vacancy), the candidate completing the profile, an interview coming up. **Resuelto (2026-12-20, D136) for the profile: «… completó su perfil» to líder and apoyo, once.** A new client comment is the most important one to add.
- `/mis-candidatos` has «Nuevo candidato» — but HU-R3 says it is created «desde la vacante»; both work; fine.

---

## 4. Candidatos (`juan.perez@demo.test`, 375 × 812)

- `/entrar`: «Mi postulación · Te enviaremos un enlace a tu correo para entrar, sin contraseña.» Hint «El correo con el que te registraron». After sending: «Te enviamos un enlace a … Ábrelo en este dispositivo para entrar.» Good; the "this device" restriction should be explained (people open mail on the phone and the app on a PC). **Resuelto (2026-12-20): «Si lo abres en otro dispositivo, te pediremos tu correo otra vez.»**
- (Medium) After sign-in the app lands on **«Mi perfil»** (a long form), not on «Mi postulación». First-time candidates want "how am I doing" first; the profile can be a highlighted pending task on that screen.
- Header shows logo + «Mi postulación» (the app name) and a tab also called «Mi postulación»: same words for two things. **Resuelto (2026-12-20, D139): the tab is «Mi avance».**
- `/perfil`: fields in ALL CAPS (X3). «Estado de nacimiento» empty although CURP encodes it. **Resuelto (2026-12-20, D136): taken from the CURP.** Good hints («13 caracteres, con homoclave», «11 dígitos», «Es el correo con el que entras; para cambiarlo, pídeselo a tu reclutador»). No bank or payroll wording (HU-C2 passes).
- `/documentos`: «Sube una foto clara o un PDF de cada documento (máximo 10 MB)…» good. «33 % · 2 de 6 obligatorios entregados · Candidato — estándar» — the template name means nothing to a candidate; remove it. A hired candidate still sees six «Pendiente» items with no indication whether they are still required. **Resuelto (2026-12-20, D139): «Quien te acompaña en el proceso te dirá si aún hace falta alguno.»**
- (High) `/postulacion` for a hired candidate: the stepper «Recibida ✓ — Contactado ✓ — Entrevista ✓ — 4 Resultado» shows the last step as an **unfinished "4"** right above «¡Felicidades! La empresa te contrató». Also there is no «Apto»/«Seleccionado» step although the app says «Te seleccionamos para presentarte con la empresa» at that stage.
- (Medium) The scheduled interview (date, place «HEB Monterrey Centro, recepción») is **not shown to the candidate**, though the client sees it. The candidate is the one who must attend.
- «Tu reclutador · Mónica Soto · monica.soto@demo.test»: email only, no phone/WhatsApp (HU-C4 says "contacto"). **Resuelto (2026-12-20, D134): phone and «WhatsApp» link in «Te acompaña».**
- (Low) Account menu at 375 px: the theme toggle «Claro / Oscuro / Automático» overflows; «Automático» is cut off. A theme switch is unnecessary for candidates. **Resuelto (2026-12-20, D137): icon-only picker that fits, and the email under the name.**
- Not shown by the demo: requesting a link for an unknown email, signing out, the privacy notice text after the first time (no way to reread it).

---

## 5. Clientes (`gabriela.villarreal@demo.test`)

- `/vacantes`: card «HEB – Auxiliar de limpieza · Cubierta · 2 de 2 contratados · 0 días abierta · Reclutador líder: Mónica Soto» and stage counters. The client prefix «HEB –» is redundant inside HEB's own portal. **Resuelto (2026-12-20, D133): the portal shows the puesto alone.**
- (High) **No phone for the leader** — HU-K2 requires «reclutador líder (nombre y teléfono)»; the demo caption repeats it but only the name is on screen.
- (High) `/vacantes/:id` for hired candidates shows «Documentos: 0 %» (Ana) and «33 %» (Juan) next to «Contratado», plus a past «Entrevista: 20/12/2026 10:00». The client sees people hired with almost no documents. And the **start date («Fecha de ingreso») is not shown** — it is the single thing the client needs after a hire.
- Privacy footnote «Los nombres aparecen cuando el candidato es Apto; antes solo se muestran sus iniciales.» Good.
- «Comentarios» tab lists the latest messages with «Tú · …» and a chevron; clear. Comments cannot be linked to a candidate (see §2).
- Mobile (375 px): layout works; the stat cards leave a half-empty row («Reclutador líder» alone). **Resuelto (2026-12-20, D137): «Responsable» takes the full row under 600 px; days read «Menos de 1 día / 1 día / N días» as in the staff app.**
- No Nómina wording found in the portal or its email. The email has a grammar error: «te dio acceso **a el** Portal de clientes como Cliente» → «al Portal de clientes»; «como Cliente» is redundant.

---

## 6. Gaps in the user stories (PDF)

1. **HU-A1**: no criterion for the recovery-code path or for losing the phone (admin «Restablecer verificación en dos pasos» exists, untested by any story).
2. **HU-A2**: says nothing about which catalogs a recruiting-only admin should *not* see (Bancos, Días festivos, Empleado template). Add «No veo catálogos de nómina».
3. **HU-A3/A6**: sites are captured but never used by a vacancy; add «La vacante se liga a un sitio» or drop sites from the story.
4. **HU-A5**: should state the recruiter's phone is captured (needed by HU-K2/C4).
5. **HU-A6**: missing «Banco de pago» justification (D101) and a story for **cancelling / pausing a vacancy** and for editing a covered one.
6. **HU-A10**: «Días abierta» with same-day data; criterion should define rounding. Only 2 of 6 reports are covered; add criteria for Embudo and Fuentes.
7. **HU-R2**: «qué hay pendiente» has no concrete criterion (interviews today, documents to review). Add a recruiter home.
8. **HU-R5**: no criterion for marking an interview as done / no-show, or for the candidate seeing the interview.
9. **HU-R6**: «el candidato ve el motivo» — add «y recibe un correo». Add a criterion that the typed NSS/CURP is visible to the recruiter.
10. **HU-R7**: no criterion that the recruiter is **notified** of a client comment.
11. **HU-R8**: no criterion about **undoing** a hire (Contratado → other stage) and what happens to «Cubierta». No criterion that the client sees the start date.
12. **HU-C4**: «contacto de mi reclutador» undefined (email? phone?); add «veo mi entrevista (fecha y lugar)». The stepper end-state is unspecified.
13. **HU-K2/K3**: phone of the leader is required but not delivered; decide whether hired candidates' % documents should be shown to the client.
14. **Missing stories**: (a) a candidate with two applications (registry reuse); (b) deactivating a recruiter and reassigning her vacancies; (c) revoking a client contact's portal access; (d) candidate notifications by email; (e) the admin dashboard «Inicio»; (f) «Duplicar vacante».
15. Doc hygiene: the PDF still points to the **DEV** URLs and cites `docs/SPEC.md §…` in its header («Fuentes»): fine for the team, but don't hand that page to the client.

## 7. Gaps in the guided demo

1. **Preparado steps hide real UX**: HU-R1 password setup («Mónica define su contraseña… (en DEV abre la página de Firebase)») is done out of sight — that Firebase page is English and unbranded on DEV; the client will hit it on day one. Show it, or fix it first (custom action handler in Spanish).
2. Section E «Ana ya pasó por Contactado, Entrevista y Apto» and section D «Cajero» are preparado: fine, but say so in the caption, which it does.
3. The demo never shows **«Inicio»**, the Vacantes filters, «Duplicar vacante», the four other reports, «Exportar PDF», editing a client, the candidate list filters, «Buscar en el registro», or the bell's click-through.
4. At 1280 px the Kanban hides «Apto»/«Contratado»; scroll the board (or zoom out the window) before the drag steps so the audience sees the target column.
5. After the hire the demo does not show what the **client** sees for the candidate (0 % documents, stale interview, no start date). Either fix those or avoid scrolling there.
6. HU-K2 caption says the card has the leader's phone; the screen does not — the presenter would be caught out. Change the app or the caption.
7. The demo shows a hire with 4 mandatory documents missing: intentional per HU-R8, but have the presenter say why (the client receives the person, documents can follow).
8. Add a 30-second "what's next" closing (emails, phone of recruiter, reports) so the client knows the known gaps are planned.
9. Consider running sections C and D windows at the same width the client will use (the phone at 375 px is good; the portal is shown desktop-only).

---

## 8. Top 15 (prioritised)

1. **High** — Remove payroll catalogs/permissions from recruiting-only admins: «Bancos» (SPEI, pagos masivos), «Días festivos», «Empleado — expediente», «CUENTA_BANCO», and the payroll checkboxes in «Permisos delegados» (D101).
2. **High** — Stop saying «Prenómina» on the admin sign-in, `<title>` and invitation emails seen by recruiters.
3. **High** — Show the recruiter's phone to the client (HU-K2) and candidate (HU-C4); add a phone field to the user/recruiter profile.
4. **High** — Client portal after hire: show «Fecha de ingreso», hide stale interview and the «Documentos: 0 %» next to «Contratado».
5. **High** — Candidate stepper: mark the last step done on hire (no «4»), add the «Seleccionado/Apto» step.
6. **High** — Guard «Mover a Nuevo/…/Descartado» from Contratado (confirm + reason, or admin-only undo).
7. **High** — Fix the «MFA» column: wrong icon for users who have 2FA on, no label; rename the header in Spanish.
8. **High** — Show the NSS the candidate typed in the admin profile; reconcile it with the «Número de Seguro Social (IMSS)» document request.
9. **High** — Candidate emails for rejected document, interview scheduled and hire; recruiter notification for a new client comment.
10. **Medium** — Show the interview (date, place) to the candidate in «Mi postulación»; allow marking interviews done.
11. **Medium** — Reflow wide tables and the 7-column Kanban for 1280 px projectors (key columns are off-screen today). **Resuelto (2026-12-20, D143).**
12. **Medium** — Add a way to cancel/pause a vacancy; restrict editing a covered one.
13. **Medium** — «Banco de pago» on a recruiting vacancy: remove or rename/explain (D101).
14. **Medium** — Display names in normal case («Juan Pérez García»), and gender-neutral role nouns («Tu reclutador», «Reclutador líder»).
15. **Medium** — Wording fixes: «a el Portal» → «al Portal»; «Buscar en el registro» → «Buscar persona ya capturada»; «Permisos delegados» → «Permisos»; «Por omisión» → «Predeterminada»; «Mi cuenta» vs «Mi perfil»; land candidates on «Mi postulación», not «Mi perfil».
