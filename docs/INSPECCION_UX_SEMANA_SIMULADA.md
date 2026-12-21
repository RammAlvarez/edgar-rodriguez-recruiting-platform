# First-time-user UX inspection — a simulated week of Reclutamiento

Inspection date: 2026-12-20. Environment: the local stack (Administración :4310, Candidatos :4301, Clientes :4302,
API :5080), on top of the existing seed data. Nómina was out of scope.

This complements `docs/INSPECCION_UX_DEMO.md` (2026-12-19, guided-demo stack). That inspection looked at each screen
with demo data; this one used the app for a simulated week at volume, with the focus on the recruiter.

## How it was done

- **Rule of the session:** no source code was read, except what was needed to sign in. `DEMO_HISTORIAS_DE_USUARIO.md`
  was available for the Administrador and Reclutador roles only; the candidate and the client were used with no
  documentation. `GUIA_DE_USO.pdf` was not read.
- **Simulated week:** 1 Administrador, 3 recruiters (Karla Mendoza Ríos, Diego Cantú Flores, Sofía Villarreal Mtz),
  6 new clients (SORIANA, OXXO, FARMACIAS DEL NORTE, TRANSPORTES REGIO, HOTEL RÍO SANTA, PLÁSTICOS APODACA),
  30 vacancies, 182 candidates in mixed stages with about 78 interviews. 106 candidates accepted the privacy notice;
  the 6 client contacts entered the portal and left 14 responses and 8 comments.
- **Done by hand in the UI:**
  - Administrador: client, site, contact invitation, recruiter invitation, vacancy, assignment; Inicio and Reportes.
  - Recruiter (Karla): candidates, stage moves, interview, hire, validate and reject documents, interview result,
    reply to the client.
  - Candidate (375 × 812): sign-in, privacy notice, Mi avance, Mis documentos, Mi perfil.
  - Client contact (OXXO): privacy notice, vacancies, a response on a candidate, comments.
- **Loaded through the API** (with each recruiter's, candidate's and contact's own account): the rest of the volume.
- **Not covered:** reusing an existing person (HU-R9), «Ver como reclutador», covering a vacancy from the UI, and all
  of Nómina.
- **Database:** `snapshots/platform-antes-2026-12-20.dump` and `snapshots/platform-despues-2026-12-20.dump`
  (`pg_dump -Fc`). The local database was left in its end-of-week state. Auth-emulator users and uploaded files are
  not in the dumps.

Severity: **High** = blocks or misleads a first-time user in daily work, or shows unfinished text to an outside
person; **Medium** = confusing or slow, worth fixing before go-live; **Low** = polish.

App texts are quoted verbatim in «». Findings seen once and not re-checked are marked *(to confirm)*.

---

## 1. Top findings

| # | Sev | Finding | Suggestion |
|---|---|---|---|
| T1 | High | **The privacy notice shows draft text to candidates and clients.** Both notices open with «Versión temporal. Este aviso se publica mientras el área legal revisa el texto definitivo. Los datos entre corchetes los completa el Administrador en Catálogos → Avisos de privacidad» and carry «[RAZÓN SOCIAL]», «[DOMICILIO COMPLETO]», «[CORREO DE PRIVACIDAD]». | Fill in the real data and remove the draft paragraph before any outside user sees it; consider blocking publication while brackets remain. |
| T2 | High | **«Pendiente de autorización» floods the recruiter's screens.** The consent to share data with the client is optional and off by default, so most Apto and Contratado cards carry a red chip, and Mi día listed 26 rows at one point (12 after two thirds of the candidates accepted). The recruiter has no action to resolve it, and the client sees only initials. | Decide how the consent is asked (needs a D-number). At least: neutral colour for the chip, a «Pedir autorización» action per row, and a cap with «Ver todos» in Mi día. |
| T3 | High | **Marking an interview result takes too many steps.** «Marcar resultado» in Mi día only navigates to the profile; there the same button opens the full «Editar entrevista» form, focused on the date; then a dropdown, then «Guardar». | «Asistió» / «No se presentó» buttons directly in Mi día. The follow-up dialog (reschedule or discard, reason prefilled) is good and should stay. |
| T4 | High | **The interview date field accepts a wrong year silently.** The native date-time input does not advance after the year: typing `21122026 1030` gives year 202610 and then «campo obligatorio». | A date picker plus a separate time field, or quick picks («Mañana 10:00»). |
| T5 | High | **A covered vacancy leaves candidates hanging.** OXXO – Auxiliar de limpieza was «Cubierta» with one candidate in Nuevo and one in Apto, and the recruiter's view offers nothing to close or move them. Covered vacancies also reject new candidates (409 «La vacante ya está cubierta»), so no backups can be added. | On covering, ask what to do with the rest (close with a notice, or move to another vacancy). |

---

## 2. Administración — Reclutador (Karla Mendoza Ríos)

### First sign-in and Mi día
| # | Sev | Finding | Suggestion |
|---|---|---|---|
| R1 | Low | Set-password page has no show-password toggle. | Add it. |
| R2 | Medium | Mi día for a new recruiter with 13 vacancies is all zeros and says everything is up to date; it does not say «13 vacantes sin candidatos». Empty texts mislead («Todos tus candidatos…» with 0 candidates). | A first-day state that points to the assigned vacancies by priority. |
| R3 | Medium | The bell shows 13 separate «Te asignaron…» notices in a narrow panel that opens at the top, over the logo, far from the bell. | Group them («Te asignaron 13 vacantes»); open the panel next to the bell. |
| R11 | Medium | Mi día has no section for new candidates not yet contacted, nor for candidates in Entrevista with no interview scheduled. «Confirmar ingreso» only navigates to the profile, where «Ingreso confirmado» must be clicked again. A space is missing in «¿Se presentó a su ingreso?Fecha de ingreso». | Add the two sections; make the button act in place. |
| R26 | Low | Each interview row repeats the recruiter's own name; interviews without a place say «Sin lugar». | Show the interviewer only when it is someone else. |
| R24 | Medium | Bell notices stay unread and still say «Revísalo y valídalo o recházalo» after the document was reviewed. | Mark as done when the action is taken. |

Works well: Mi día as a single inbox (interviews, results, documents, client comments and responses, stalled
candidates).

### Capturing candidates
| # | Sev | Finding | Suggestion |
|---|---|---|---|
| R5 | High | «Nuevo candidato» defaults to «Buscar persona»; a search with no match shows nothing (no «sin resultados → crear»), the hint still says «Escribe al menos 3 caracteres», and the typed name is not carried to «Crear nueva persona». | Show «No encontramos a nadie. Crear a "…"» and prefill the form. |
| R6 | Medium | Submitting with «Fuente» empty (below the fold) does not scroll to the error; it looks as if nothing happened. | Scroll to and focus the first invalid field. |
| R7 | Medium | «Fuente» is a fixed list (Facebook, LinkedIn, WhatsApp, Referido, Bolsa de trabajo, Otro): no volanteo, feria, Indeed/OCC or walk-in, and «Otro» has no text. | Make it a catalog; free text for «Otro». |
| R8 | Medium | After saving, the panel closes; there is no «Guardar y capturar otro». With 5–10 candidates per vacancy this is repetitive. | Add it. |
| R9 | Medium | «Cancelar» with typed data closes without confirming. | Confirm when the form is dirty. |
| R10 | Low | The duplicate-phone warning appears under «Correo», not under «Celular», and is red although it does not block. | Place it by the phone, in a warning colour. |
| A8 | Medium | Phone «81 1234 5602» is rejected, and salary «$9,500» is rejected («Introduce un importe válido»). | Strip spaces, dashes, `$` and commas instead of failing. |

### Mis vacantes and the pipeline
| # | Sev | Finding | Suggestion |
|---|---|---|---|
| R12 | Medium | Mis vacantes at 1366 px: right-hand columns and the last filter are off-screen; candidates in process, priority and days open are not visible; the «Visible» chip on every row is noise. | Fewer default columns; sort by priority. See also X6 in the demo inspection (sticky first column, D143): columns are still off-screen. |
| R4 | Low | An empty kanban gives no guidance. | «Captura tu primer candidato» with the button. |
| R13 | Medium | Kanban cards are tall (about 2.5 visible at 768 px) and lack the phone, the interview date (Entrevista column) and the discard reason (Cerrados). The ⋮ menu only has «Mover a…». Toasts have no «Deshacer», persist across navigation and cover buttons («Guardar nota»). The «Candidatos» KPI counts closed ones. | Compact cards with the next relevant datum per column; undo in the toast. |
| R18 | Medium | The Contratado card has no menu and no start date. | Show «Ingreso: dd/mm». |
| R15 | Low | Nothing explains «No apto» versus «Descartado». | A tooltip on each. |
| R19 | Medium | The hire dialog packs three warnings (vacancy covered, 6 documents missing, no authorization) into one paragraph, and the start date has no default. | A bulleted list; default to the next working day. |

### Candidate profile, interviews and documents
| # | Sev | Finding | Suggestion |
|---|---|---|---|
| R14 | Medium | «Programar entrevista» does not name the candidate in its title; «Notas» does not say whether they are internal or sent to the candidate. | Name the candidate; label the notes. |
| R20 | Medium | Notes typed when scheduling an interview are not shown in the Entrevistas row, nor to the candidate. | Show them in the row. |
| R16 | Medium | The back link is «← Mis candidatos» even when coming from a vacancy's pipeline. Nothing shows the candidate's portal status (invitation sent, signed in, notice accepted). Notes are not labelled as internal. | Back to where the user came from; a small portal-status line. |
| R21 | Medium | The validate dialog does not show the document and asks for a full «Vigente hasta» date, while an INE only prints the year. After validating, the list shifts and the buttons move. | Preview next to the form; accept a year; keep the row height stable. |
| R22 | Medium | Rejecting a document only takes a catalog reason (Ilegible, Incompleto, Vencido…); no free text unless «Otro». | An optional note that the candidate sees. |
| R17 | Low | Mis candidatos shows «GARZA LUNA ROBERTO» while the kanban and the profile show «Roberto Garza Luna» (X3 in the demo inspection). No bulk actions. | One display format outside tables. |

Works well: search (accent- and order-insensitive), phone and WhatsApp shortcuts, the discard dialog (says an email
goes out without the reason), the reply to the client with the «Nota interna» option.

---

## 3. Administración — Administrador

| # | Sev | Finding | Suggestion |
|---|---|---|---|
| A1 | Low | Lists mix ALL-CAPS seeded names with mixed-case new ones; client names are upper-cased silently («Soriana» → «SORIANA») while position names keep the typed case. | One rule for all. |
| A2 | Medium | Clientes at 1024 px: columns cut off, no scroll cue, no visible search. | As R12. |
| A3 | Low | «Nuevo cliente»: only «Nombre corto» is marked `*`; nothing says the rest is optional. | «(opcional)» on the others. |
| A4 | Low | Validation messages mix verbs («Introduce un correo válido», «Escribe 10 dígitos»). | Pick one. |
| A5 | Medium | «Nuevo sitio» has a «Zona» list (municipalities) and a free-text «Municipio»: the same concept twice. The 51-item list has no search box. | One field; a searchable select. |
| A6 | Medium | After inviting a contact the chip says «Con acceso al portal» before they ever sign in; no resend action; the delete icon disappears with no explanation. | «Invitación enviada» until first sign-in; «Reenviar». |
| A7 | Low | The browser tab title is «Cliente», not the client's name. | Use the record's name. |
| A9 | Medium | «Nueva vacante» has about 20 fields in one column with no sections; the «Banco de pago» helper text overlaps the next field. | Sections (Puesto, Condiciones, Requisitos). |
| A10 | Low | A vacancy has «Zona» but no link to the client's site. | Pick the site; derive the zone. |
| A11 | Low | Reclutadores cards have no «invitación pendiente» state; «66 %» is truncated; no period is stated. | — |
| A12 | Medium | Recruiter detail at 1366 px: the actions column is clipped («Hacer líder» cut, «Quitar» off-screen). | As R12. |
| A14 | Medium | Reportes → Rendimiento por reclutador: the table is cut at 1366 px; vacancies where the recruiter is only support appear with zeros and read as poor performance; no totals. Inicio has no recruiting alerts (unanswered client comments, load per recruiter). | Separate or hide support rows; a totals row; two alert cards in Inicio. |

---

## 4. Candidatos (375 × 812, no documentation)

| # | Sev | Finding | Suggestion |
|---|---|---|---|
| C1 | Medium | Entering takes two emails: the invitation, then typing the email and waiting for a second link. After sending, the heading still says «Te enviaremos…»; no resend, no spam hint. | Let the invitation link sign in directly; a «Reenviar» button. |
| C2 | High | See T1. Also: the notice sits in a small nested scroll box, and the explanation of the optional checkboxes comes after them. | Full-height notice; explanation before the boxes. |
| C3 | Medium | Mi avance: steps 4 and 5 have no name; the interview lacks weekday, interviewer and map; nothing about the vacancy (salary, schedule); no nudge to complete the profile or upload documents. | Name every step; a «Siguiente paso» card. |
| C4 | Medium | Mis documentos says «Aunque ya escribiste la CURP en Mi perfil, sube el documento oficial» (same for NSS) when the candidate has not typed them. | Show it only when the value exists. |
| C5 | Low | Mi perfil: the CURP hint and error are clipped by the next field; the address is all free text (no postal-code lookup); the birth date did not refresh after typing the CURP until saving *(to confirm)*. | — |

Works well: uploading (one tap, immediate «En revisión», clear toast), CURP validation, the «Mis autorizaciones»
section to change the optional consents later.

---

## 5. Portal de clientes (no documentation)

| # | Sev | Finding | Suggestion |
|---|---|---|---|
| CL1 | High | See T1. | — |
| CL2 | High | Too little to decide on: per candidate the client sees the name, the source («Facebook») and «capturado el…», the offered salary, an interview date and a documents percentage. No experience, no CV. | A short recruiter summary per presented candidate; drop the source. |
| CL3 | Medium | «Nuevo» means two things: the chip «1 candidato nuevo» (new for the client) next to the «Nuevo» stage counter. | «1 sin revisar». |
| CL4 | Medium | «Agendar entrevista» appears beside «Entrevista: 19/12/2026 15:00», which is the agency's past interview. | Label it «Entrevista con Workforce Solutions» or hide past ones. |
| CL5 | Low | «Cubierta» with «5 días abierta»; a hired candidate with a start date is shown as «Nuevo para ti» with all 6 documents missing and nothing the client can do. | «Cubierta en 5 días». |

Works well: the vacancy cards, the response flow (immediate «Tu respuesta: …» and «Le avisamos a…»), comments
addressed to the responsible recruiter by name.

---

## 6. Suggested order of work

1. **Decisions first (need a D-number in `docs/PLAN.md`):** T1 (real privacy-notice data) and T2 (how the
   client-transfer consent is asked).
2. **Recruiter's daily friction:** T3, T4, T5, R5, R8, R21, R22.
3. **Consistency and polish:** names (R17, A1), clipped tables (R12, A2, A12, A14), stale notices (R24), wrong or
   contradictory texts (C4, CL3, CL4, CL5).
4. **Still to inspect:** reusing an existing person, «Ver como reclutador», covering a vacancy from the UI, and a
   comparison against `GUIA_DE_USO.md`.
