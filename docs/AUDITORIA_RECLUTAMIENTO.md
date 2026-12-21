# Recruiting audit — product and UX

Three passes. Pass 1 (§1–§6) is the **recruiter's** day, end to end. Pass 2 (§7) covers the client and the
Administrador. Pass 3 (§8) covers unexplored paths and edge cases, and closes with the consolidated backlog (§9), the
to-be recruiter flow (§10) and the benefits for candidates and clients (§11).

App texts are quoted verbatim in «». Severity: **High** = a recruiter loses work, makes a mistake the client sees, or
must run part of the process outside the app; **Med** = slows the recruiter down every day or confuses her; **Low** =
polish.

---

## 1. Scope and method

**Date:** 2026-12-19, on branch `demo-guiada`.

**Environment:** the guided-demo stack only: Administración :4320, Candidatos :4321, Clientes :4322, API :5090, auth
emulator :9299. It started from snapshot **fin**: HEB «Auxiliar de limpieza» filled, Juan and Ana hired, «Cajero» with
Carlos, and the other seed clients. The browser viewport was 1211 × 908 px, close to a 1280 px laptop or projector.

**Accounts used:**
- Mónica Soto (Reclutador): she had only one vacante, already filled.
- Laura Treviño (Reclutador): she leads «LOGÍSTICA CUMBRES – Ayudante general» and «DISTRIBUIDORA NORTE – Operador de
  montacargas».
- `edgar@demo.test`: used once, to give Mónica an open vacante. He assigned «HEB – Cajero» to Mónica as líder and to
  Laura as apoyo, and turned on «Visible en el portal del cliente».
- `gabriela.villarreal@demo.test` (client, portal) and a new fictitious candidate, Rodrigo, in the candidate app. Both
  were used only to trigger what the recruiter receives.

**What was done as a recruiter (all data fictitious):**

| # | Action | Who / where |
|---|---|---|
| 1 | Start screen, the bell, «Mi perfil» | Mónica, Laura |
| 2 | Capture a new person, «Rodrigo Salinas Tapia» (WhatsApp, with email) | Laura, Ayudante general |
| 3 | Reuse an existing person: Juan Pérez, hired at HEB the same day | Laura, Ayudante general |
| 4 | Kanban drags: Nuevo → Contactado → Entrevista; Contactado → Apto (by accident, see R-1); Apto → No apto with a reason | Laura |
| 5 | Descartado with a reason from the stage menu | Laura (Juan) |
| 6 | Schedule an interview, reschedule it, set «Resultado» to «Asistió» | Laura (Rodrigo) |
| 7 | Write a note | Laura |
| 8 | Rodrigo uploads his INE and comprobante; Laura validates the INE and rejects the comprobante with a reason | candidate app + Laura |
| 9 | Add an email to a candidate who had none, and send him the invitation | Mónica (Carlos) |
| 10 | Move Carlos to Apto. The client comments; Mónica answers from the bell | Mónica, Gabriela |
| 11 | Hire Carlos with a start date of 05/01/2027 | Mónica |
| 12 | What happens after the hire: the vacante, the client portal, and Carlos's other open application | Mónica, Laura, Gabriela |
| 13 | What a recruiter cannot do: `/reportes`, another recruiter's vacante and candidate by URL | Laura |

**Emails** were checked in `demo/.state/api.log` (subjects only). **Code** was read only to confirm behaviour seen on
screen: `stage-move.ts`, `kanban.ts`, `NotificationJobs.cs` and the `NotificationKind` enum.

**Compared against:**
- `docs/SPEC.md` §3.5, §4.1–4.8 and §7;
- `docs/PLAN.md` D101–D113;
- `docs/DEMO_HISTORIAS_DE_USUARIO.md` (HU-R*);
- the previous inspection `docs/INSPECCION_UX_DEMO.md`;
- a research summary of standard staffing-agency practice in Mexico (operational / hourly hiring).

**Data:** the demo was restored to **fin** at the end (`npm run demo:restore -- fin`). None of the pass 1 data
(Rodrigo, Juan's second application, Carlos hired, the Cajero assignments and comments) is left for pass 2.

---

## 2. Recruiter flow (diagram)

The flow as it **actually** works today. Solid arrows are recruiter actions. Dotted arrows are side effects: emails,
bell notifications and portal visibility. Red nodes are pain points, numbered by the findings in §5.

```mermaid
flowchart TD
  %% Actors
  classDef rec fill:#e3ecff,stroke:#3557b7,color:#0b1d4d
  classDef cand fill:#e6f6ea,stroke:#2e7d4f,color:#0d3b1f
  classDef cli fill:#fff4dc,stroke:#b7831b,color:#4a3205
  classDef adm fill:#efe6fa,stroke:#6a3fb0,color:#2a1250
  classDef sys fill:#f2f2f2,stroke:#888,color:#222
  classDef pain fill:#fde2e1,stroke:#c0392b,color:#5b0f0a,stroke-width:2px

  A0["Admin: crea vacante, «Visible en el portal», opcional"]:::adm
  A1["Admin: asigna líder / apoyo"]:::adm
  N1["Campana: «Te asignaron … como líder/apoyo»"]:::sys
  P1["R-9 La reclutadora no sabe si el cliente ve la vacante"]:::pain
  A0 --> A1 -.-> N1 --> S0
  A0 -.-> P1

  S0["Reclutadora entra → «Mis vacantes»: tabla, las Cubiertas también"]:::rec
  P2["R-3 Sin «Mi día»: entrevistas de hoy, documentos por revisar, comentarios sin responder"]:::pain
  S0 -.-> P2
  S0 --> S1["Abre vacante → Pipeline: Kanban de 7 columnas, 4 visibles a 1280 px"]:::rec
  P15["R-15 Apto · No apto · Contratado · Descartado fuera de pantalla"]:::pain
  S1 -.-> P15

  S1 --> C0{"«Nuevo candidato»"}:::rec
  C0 -- "Crear nueva persona" --> C1["Captura nombre, celular, correo, fuente, sueldo"]:::rec
  C0 -- "Buscar persona ya capturada" --> C2["Elige por nombre / CURP / celular"]:::rec
  P2b["R-2 No muestra otras postulaciones, p. ej. ya contratado hoy en HEB"]:::pain
  P17["R-17 Sin aviso de celular duplicado"]:::pain
  C2 -.-> P2b
  C1 -.-> P17
  C1 & C2 --> K0["Tarjeta en «Nuevo» · vacante → En proceso"]:::rec
  E1["Correo al candidato: «Tu postulación: Cliente – Puesto»"]:::cand
  K0 -. "si tiene correo" .-> E1
  P14["R-14 El aviso no dice que se envió un correo"]:::pain
  K0 -.-> P14

  K0 --> K1["Arrastra → Contactado"]:::rec
  K1 --> K2["Arrastra → Entrevista"]:::rec
  P6["R-6 No abre «Programar entrevista»"]:::pain
  K2 -.-> P6
  K2 --> I1["Perfil → pestaña Entrevistas → «Programar entrevista»"]:::rec
  E2["Correo «Tu entrevista: …» · el candidato la ve en Mi postulación"]:::cand
  I1 -.-> E2
  I1 --> I2["Reprograma: editar fecha"]:::rec
  P5["R-5 Reprogramar no avisa · sin recordatorio ni confirmación"]:::pain
  I2 -.-> P5
  I2 --> I3["«Resultado»: Asistió / No se presentó"]:::rec
  P6b["R-6 No propone la siguiente etapa"]:::pain
  I3 -.-> P6b

  subgraph DOCS [Documentos en paralelo]
    D0["Candidato entra por enlace, acepta aviso, sube INE / comprobante"]:::cand
    N2["Campana: «… subió …», una por subida, a la dueña de la postulación"]:::sys
    D1["Reclutadora: campana → perfil"]:::rec
    P4["R-4 Abre la pestaña equivocada y la página no se actualiza: 0 %"]:::pain
    D2["«Actualizar» → Documentos → ojo, sale de la app → Validar / Rechazar con motivo"]:::rec
    E3["Correo «Revisa tu documento: …» con el motivo"]:::cand
    P19["R-19 / R-20 Motivo libre · sin vista lado a lado · sin «recordar pendientes»"]:::pain
    D0 -.-> N2 --> D1 -.-> P4
    D1 --> D2 -.-> E3
    D2 -.-> P19
  end

  I3 --> AP["Mover a «Apto»: arrastre o menú"]:::rec
  K1 -- "arrastre directo, sin confirmación" --> AP
  P1b["R-1 Sin confirmación ni «presentación»: el nombre se revela al instante"]:::pain
  AP -.-> P1b
  V1["Portal: nombre completo, sueldo ofrecido, entrevista, % documentos"]:::cli
  AP -.-> V1
  P10["R-10 El cliente no recibe correo ni aviso"]:::pain
  V1 -.-> P10
  AP --> X1["No apto / Descartado con motivo en texto libre"]:::rec
  P8["R-8 Sin catálogo de motivos"]:::pain
  X1 -.-> P8

  V1 --> CL1["Cliente escribe en «Comentarios» de la vacante"]:::cli
  N3["Campana a líder y apoyo: «El cliente comentó en …» · resumen diario por correo si no la lee"]:::sys
  CL1 -.-> N3 --> R1["Campana → vacante, abre Pipeline, → pestaña «Comentarios del cliente» → responde"]:::rec
  P11["R-11 Comentario por vacante, no por candidato · la entrevista con el cliente se recaptura a mano"]:::pain
  R1 -.-> P11
  R1 -.-> V2["Portal: la respuesta aparece, sin correo al cliente"]:::cli

  R1 --> H1["Menú de etapa → «Mover a Contratado» → fecha de ingreso, avisa documentos faltantes"]:::rec
  E4["Correo «¡Felicidades! La empresa te contrató: …» con fecha de ingreso"]:::cand
  V3["Portal: «Fecha de ingreso» · vacante +1, Cubierta al completar"]:::cli
  H1 -.-> E4
  H1 -.-> V3
  P2c["R-2 Sus otras postulaciones abiertas siguen igual · nadie avisa a la otra reclutadora"]:::pain
  P16["R-16 «Días de proceso» cuenta hasta la fecha de ingreso futura"]:::pain
  P22["R-22 Después: sin «¿se presentó?», sin garantía · entrevista sigue «Pendiente»"]:::pain
  H1 -.-> P2c
  H1 -.-> P16
  H1 --> FIN["Fin para la reclutadora, D101: el contratado es empleado del cliente"]:::rec
  FIN -.-> P22
  ADM2["Solo Admin: sacar de Contratado con motivo, D109"]:::adm
  FIN -.-> ADM2
```

**Who acts, in short:**
- **Administrador:** creates and assigns the vacante, sets «Visible en el portal», and is the only one who can undo a
  hire.
- **Reclutadora:** everything from capture to hire.
- **Candidato:** signs in by email link, accepts the aviso, completes the profile, uploads documents and sees the stage
  and the interview.
- **Cliente:** sees the vacante, initials before Apto and the full name from Apto on, and comments per vacante.

**What each step triggers, in short:**

| Trigger | Bell | Email |
|---|---|---|
| Vacante assigned | the recruiter | — |
| Candidate captured with an email | — | candidate: «Tu postulación: …» |
| Interview scheduled | — | candidate: «Tu entrevista: …» |
| Interview rescheduled | — | **nothing** |
| Document uploaded | the recruiter who owns the application (not the apoyo; corrected in pass 2) | — |
| Document rejected | — | candidate: «Revisa tu documento: …» |
| Moved to Apto | — | **nothing** (the portal changes silently) |
| Client comment | líder and apoyo | daily digest only if unread |
| Recruiter reply | — | **nothing to the client** |
| Hired | — | candidate: «¡Felicidades! La empresa te contrató: …»; **nothing to the client** |
| Vacante idle for 7 days | the líder | — |

---

## 3. Step-by-step analysis

Click counts are the minimum seen with a mouse at 1211 px wide. Typing counts as one step per field.

### 3.1 Start of day — «Mis vacantes»

- **What she sees:** a table: Cliente, Puesto, «Mi rol» («Líder» / «Apoyo»), Zona, Solicitadas, Contratados,
  Prioridad, Estatus, Días abierta. Filters: Cliente and Estatus.
- **Mónica's case:** her only row was a *Cubierta* vacante. With nothing open, the screen gives her nothing to do and no
  hint of what is next.
- **Laura's case:** at 1211 px the long client names push «Contratados», «Prioridad», «Estatus» and «Días abierta» off
  screen. The previous inspection reported this (X6); it still happens for the recruiter.
- **Missing:**
  - a «Mi día» view: interviews today and tomorrow, uploads to review, client comments without a reply, candidates
    without movement for N days;
  - a default «Activas» filter: *Cubierta* rows are listed together with active ones (for Laura, the filled «Cajero»
    comes first).
- **The bell is the only to-do list.** It works: assignment, uploads and client comments arrive within seconds.
  - Read and unread items look the same.
  - Each re-upload adds another «… subió Comprobante de domicilio» line, with no «volvió a subir».
  - Unread items are emailed in a daily digest (`NotificationsDigestJob`). That is good, but nothing on screen says
    so.
- **Must remember outside the app:** which candidates she promised to call back, which interviews are today, which
  client is waiting for an answer.

### 3.2 Capture a candidate

**New person** — 1 screen, about 10 steps:
1. «Nuevo candidato» (from the vacante, or from «Mis candidatos» with a Vacante dropdown that correctly lists only her
   open vacantes);
2. switch to «Crear nueva persona» (the panel opens on «Buscar persona ya capturada»);
3. Nombre(s), Apellido paterno, Apellido materno, Celular, Correo;
4. «Fuente» (2 clicks);
5. «Sueldo ofrecido»;
6. «Guardar».

Toast: «Rodrigo Salinas Tapia agregado a LOGÍSTICA CUMBRES – Ayudante general».
- The candidate is emailed «Tu postulación: LOGÍSTICA CUMBRES – Ayudante general». Neither the form nor the toast says
  so (R-14).
- «Referido» has no «referido por» field. Referral tracking is standard practice.
- Duplicates are detected by CURP/RFC only (HU-A8). WhatsApp leads usually arrive with a phone only. The seed already
  has two different people on 8110000101 (Patricia Moreno, Carlos Rangel) and two on 8110000100, and nothing flags it
  (R-17).

**Reuse an existing person** — about 6 steps: type 3 characters, pick «PÉREZ GARCÍA JUAN · PEGJ950312HNLRRN05»,
Fuente, Guardar.
- The new application shares the profile and the documents: the INE was already «Validado». This is the main benefit
  of the registry, and it works.
- The search result and the new profile say nothing about the person's **other applications**. Juan had been hired at
  HEB that same afternoon, and Laura added him to another client without any warning (R-2).
- A recruiter also sees the full CURP of a person who belongs to another recruiter's process in the search result.
  This is acceptable inside the agency, but it is a privacy decision to confirm (§6).

### 3.3 Kanban moves

- **Dragging works, with immediate toasts** («Rodrigo Salinas Tapia → Contactado»). A drop on «No apto» or
  «Descartado» opens «No apto: María Treviño Saldaña · Motivo*». Good.
- **Only 4 of 7 columns are visible.** The rest sit behind a «Más etapas» arrow. While dragging María toward the right
  edge, the drop landed on the half-visible **Apto** column. She went from Contactado to Apto with no interview and no
  confirmation, and her full name became visible to the client at once (R-1, R-15). There is no undo on the toast.
- **The card reads «WhatsApp · 7 d»**, which is days since capture (`daysInProcess`), not days in the current stage.
  «Stuck in Contactado for 7 days» cannot be seen.
- **Moving to Entrevista** does not ask for, or open, the interview form (R-6).
- **The stage menu** on the profile («Nuevo ▾» → «Mover a …») offers every stage, as decided (free order). For a hired
  candidate the recruiter sees only a static «Contratado» pill (D109 works).
- **Reasons are free text** (R-8), so report 4's «drop-off per stage with motivo» cannot group them. The card in «No
  apto» does not show the reason; the profile header does («Motivo: Ya fue contratado en otra vacante»).

### 3.4 Interview — schedule, reschedule, result

**Schedule** — about 8 steps, not counting the separate stage move:
1. «Ver perfil»;
2. tab «Entrevistas»;
3. «Programar entrevista»;
4. date and time (native picker);
5. Entrevistador;
6. Lugar;
7. «Guardar».

Toast «Entrevista programada»; the candidate gets «Tu entrevista: …» and sees it in «Mi postulación» with the date,
time and place (D106). Good.

Problems:
- «Entrevistador» defaults to «Sin asignar», not to the signed-in recruiter. The list holds only staff (Administrador
  Demo, Carla Reyes, Edgar, Laura, Mónica). The most common hourly-hiring case, an interview with the **client's**
  manager, cannot be recorded as such.
- «Lugar» is free text, though the client's «Sitios» exist (HU-A3 says sites are «dónde se entrevista»).
- The hint «La etapa del candidato se cambia en el Pipeline» confirms that the two actions are manual and separate.

**Reschedule:** opening the card shows «Editar entrevista». Changing 22/12 11:00 to 23/12 12:00 sends **nothing**
(known in D107, «a reschedule sends nothing yet»). The candidate's only email still says 22/12 11:00; «Mi postulación»
shows the new time. With 30–50 % no-shows in hourly hiring, this is the most expensive gap in the interview step (R-5).
- There are no reminders (the day before, two hours before).
- The candidate cannot confirm attendance.
- There is no «Cancelar entrevista» status.

**Result:** «Resultado» Pendiente / Asistió / No se presentó, inside the same edit form; about 5 steps.
- It accepts «Asistió» for an interview dated in the future.
- It does not offer the next step («¿Mover a Apto / No apto?»). «No se presentó» does not suggest «Descartado · No se
  presentó» and is not counted anywhere as a no-show rate (R-6).
- After a hire the interview stays «Pendiente»: Juan, hired on 19/12, still shows the 20/12 10:00 interview as pending.

### 3.5 Notes

- The editor sits on the profile («Título / Subtítulo / Sección», bold, italic, lists, link). Typing plus «Guardar nota»
  is 2 steps. The note shows «Laura Treviño · 19/12/2026 16:16 · Editar». Good.
- Notes belong to the application, so Laura does not see Mónica's notes on Juan from the HEB process. That may be
  intended, but it hides useful history when a person is reused (R-2).

### 3.6 Document review

1. The bell says «Rodrigo Salinas Tapia subió Identificación oficial (INE/IFE)».
2. Clicking it while already on Rodrigo's profile changes nothing: the page stays on the «Entrevistas» tab and, after
   switching to «Documentos», still shows «0 % · 0 de 6» until «Actualizar» is pressed (R-4).
3. The eye icon opens the stored file in a new window or, if the popup is blocked, replaces the app with the raw file.
   The recruiter leaves the checklist to look at the document and comes back with Back (R-19).
4. «Validar» → «Validado», toast «Documento validado». It can be done without opening the file.
5. «Rechazar» → «Rechazar documento · Motivo*» (the title does not name the document) → «Rechazado» plus the reason.
   The candidate gets «Revisa tu documento: Comprobante de domicilio» (D107). The toast «Documento rechazado» does not
   mention the email.

About 7 steps per document. Other problems:
- **The checklist counts unreviewed uploads as delivered.** «2 de 6 obligatorios entregados» counts an «Entregado»
  file nobody reviewed; Juan was hired with an unreviewed comprobante.
- **Typed data does not satisfy the matching documents.** The CURP and NSS typed by the candidate are now shown (the
  inspection's #8 is fixed), but they do not satisfy the «CURP» and «Número de Seguro Social (IMSS)» rows, which stay
  «Pendiente». This is confusing for both sides.
- **No «Recordar documentos pendientes».** The recruiter chases missing files by WhatsApp, outside the app (R-20).

### 3.7 Present to the client (Apto)

- **One click from the stage menu, or a drag.** No confirmation, no «presentation» note for the client, no email or
  bell to the client (R-1, R-10). Rodrigo was moved to Apto before he ever saw or accepted the aviso de privacidad, and
  the profile does not show whether he has (R-27).
- **The recruiter cannot see whether the client sees anything.** «HEB – Cajero» was not «Visible en el portal» until
  the owner switched it on, and nothing in the recruiter's vacante header says so (R-9). Laura's LOGÍSTICA CUMBRES
  vacante has no portal indicator either.
- **What the client then sees** (checked in the portal): «Carlos Rangel Pérez · Bolsa de trabajo · capturado el
  19/12/2026 · Documentos: 0 % · Apto». It has no buttons; the client can only write a comment.

### 3.8 Client comments and the bell

1. Gabriela writes «Nos interesa Carlos. ¿Puede venir el martes a las 9:00 a entrevista con el gerente de tienda?».
2. Within seconds both Mónica (líder) and Laura (apoyo) see «El cliente comentó en HEB – Cajero» with the text (D107
   works).
3. Clicking it opens the vacante on the **Pipeline** tab, not «Comentarios del cliente» (R-4). One more click to reach
   the thread.
4. The reply box has «Respuesta visible para el cliente» / «Nota interna (solo el equipo)» and «Enviar al cliente»,
   which is clear. About 5 steps.

Problems:
- **The client is not emailed about the reply** (R-10). The client learns about it only on their next visit to the
  portal.
- **The comment is about a candidate, but the thread is per vacante.** The client asked for an interview with Carlos,
  and the recruiter re-keys it by hand in Carlos's interview form (R-11).
- **The client's interviewer cannot be recorded** (see §3.4).

### 3.9 Hire

1. Stage menu → «Mover a Contratado» → «Contratar a Carlos Rangel Pérez»: «La vacante suma un contratado; al llegar a
   las solicitadas queda Cubierta. Faltan 6 documentos obligatorios por entregar.»
2. Fecha de ingreso, then «Marcar como contratado».

4 steps. The candidate gets «¡Felicidades! La empresa te contrató: HEB – Cajero»; the portal shows «Fecha de ingreso:
05/01/2027» and «Cubierta» (D105). Good.

Gaps:
- **The dialog does not confirm the salary.** «Sueldo ofrecido» was empty.
- **Other open applications are not mentioned.** Carlos was still in «Entrevista» at DISTRIBUIDORA NORTE, Laura's
  vacante, and Laura got no notice. Her «Mis candidatos» list shows him twice, Contratado and Entrevista (R-2).
- **«Días de proceso» becomes «17 días».** It counts up to the future start date, while the vacante says «Días
  abierta · Menos de 1 día» and the portal «0 días abierta» (R-16).
- **The client is not emailed** (R-10).

### 3.10 After the hire

- **The recruiter's view:**
  - the vacante shows *Cubierta*;
  - the candidate's profile still offers «Programar entrevista», «Subir», «Validar» and the pending interview;
  - nothing says whether collecting documents after the hire is still her job.
- **Missing compared with agency practice:**
  - confirmation that the person **started** on the date («¿Se presentó el 05/01?»);
  - a guarantee period (for example 30 days) with a «baja en garantía → reposición» path;
  - closing the other candidates of a filled vacante: the remaining Nuevo / Entrevista cards just stay.

  All three fall to the recruiter's memory (R-22).
- **No payroll path:** there is no «Convertir en empleado» or anything like it (D101 respected).

### 3.11 What a recruiter cannot do (checked)

- **Her menu:** only «Mis vacantes» and «Mis candidatos».
- **`/reportes`:** redirects silently to «Mis vacantes» (no message, Low; noted in the previous inspection).
- **Another recruiter's vacante or candidate by URL:** «La vacante no existe o no está asignada a ti.» / «El candidato
  no existe o no pertenece a tus vacantes.» Correct, and it does not say whether the record exists.
- **Contratado:** she cannot move a candidate out of it (D109).
- **Vacantes:** she cannot edit one, and has no portal-visibility control.
- **Seen but not editable:** «Banco de pago», with the explanation «Banco en el que el cliente paga la nómina…».

---

## 4. Comparison with a standard agency workflow

| Stage | Standard practice (operational / hourly staffing, MX) | Our app | Gap |
|---|---|---|---|
| Job order | Headcount, shift, worksite, pay/bill rate, SLA clock; the recruiter sees the deadline | Headcount, horario, zona, sueldo, prioridad, days open; no worksite (site), no target date or SLA | Med: no target fill date; vacante not linked to a site |
| Sourcing and capture | WhatsApp or mobile apply without an account; source and referrer tracked | The recruiter types every candidate; fuente yes, referrer no; no public apply link | Med: everything is keyed by staff; no «referido por» |
| Duplicates and talent pool | Match by phone, email or CURP; reuse «silver medalists»; see the person's history | Reuse by name, CURP or phone works; duplicate warning by CURP/RFC only; no history of other applications | **High** (R-2), Med (R-17) |
| Knock-out screening | 3–5 yes/no questions (age, shift, zone, bank debt) at capture | None; «Sexo / Edad (interno)» is on the vacante but never checked against the candidate | Med: the «Banco de pago» question (owner's key concern) is not asked of candidates |
| Candidate communication | Two-way WhatsApp or SMS templates per stage | 4 transactional emails; phone not clickable; no WhatsApp link | Med (R-21); WhatsApp is out of v1 (SPEC) |
| Interview | Self-scheduling or a confirmed slot, multi-touch reminders, no-show tracking | Manual scheduling; one email; reschedule silent; no reminders, no confirmation, no no-show metric | **High** (R-5), Med (R-6, R-7) |
| Documents (INE, CURP, RFC, NSS, comprobante, CSF…) | Checklist, auto reminders, validation with a preview, structured reject reasons | Checklist, validate / reject with a free reason and an email; no reminders; preview leaves the app | Med (R-19, R-20) |
| Submittal to the client | A «submit» step with a summary; the client approves, rejects or asks for an interview in the portal; ≤ 4:1 submittal:interview | Apto reveals the name silently; the client can only comment per vacante | **High** (R-1), Med (R-10, R-11) |
| Rejection reasons | Structured, by stage, from the agency and from the client | Free text | Med (R-8) |
| Offer and hire | Confirm salary and start; close the other pipelines; notify the client | Start date and a document warning; nothing else | **High** (R-2), Med (R-16) |
| Start and guarantee | Confirm the start or no-show; guarantee period; replacement order | Nothing after Contratado (D101 ends the process) | Med (R-22) |
| Recruiter workspace | Daily task queue (calls, interviews, docs, client replies) | Bell plus tables; no «Mi día» | **High** (R-3) |
| Metrics for the recruiter | Time to submit, time to fill, fill rate, no-show rate, stage age | Days of process (inconsistent), days open; reports are owner-only | Med (R-16); the recruiter sees none of her own numbers |
| Privacy (LFPDPPP 2025) | Versioned aviso; separate consent to transfer data to the client before submittal | Aviso accepted on first sign-in, but the name is shown to the client at Apto even if the candidate never signed in | Med (R-27), an open question |

---

## 5. Findings (pass 1)

### R-1 · High · Apto is a silent, unconfirmed disclosure to the client
- **Screen:** `/mis-vacantes/:id` Kanban; `/mis-candidatos/:id` stage menu.
- **Evidence:**
  - A drag toward the right edge dropped María Treviño on the half-visible «Apto» column: Contactado → Apto with no
    dialog. Only the toast «María Treviño Saldaña → Apto» appeared, with no undo.
  - From Apto on, the portal shows full name, sueldo ofrecido, interview date and documents % (SPEC §4.6).
  - Rodrigo went to Apto from the stage menu just as easily.
  - Moving back does not un-disclose what the client may already have seen.
- **Proposal:**
  - Make «Apto» a «Presentar al cliente» action: a confirmation that names what the client will see.
  - Add an optional short summary for the client, shown on the portal card.
  - Notify the client (bell or email, see R-10).
  - Keep drag-and-drop, but open this dialog on a drop on Apto.
  - Offer «Deshacer» on the toast for every move.

### R-2 · High · A person's other applications are invisible: reuse and hire happen blind
- **Screen:** «Nuevo candidato → Buscar persona ya capturada»; `/mis-candidatos/:id`; the hire dialog.
- **Evidence:**
  - Laura added Juan Pérez, hired at HEB the same day, to «LOGÍSTICA CUMBRES – Ayudante general». The search result
    shows only «PÉREZ GARCÍA JUAN · PEGJ950312HNLRRN05», and the new profile says nothing of the HEB hire.
  - Mónica hired Carlos at «HEB – Cajero» while his «DISTRIBUIDORA NORTE» application (Laura's) was in «Entrevista».
    Laura got no notice, and her «Mis candidatos» lists «RANGEL PÉREZ CARLOS» twice, Contratado and Entrevista.
- **Proposal:**
  - Add an «Otras postulaciones» card on the profile: vacante, etapa, recruiter, dates. Show it also as a line under
    each search result («Contratado en HEB – Cajero · 19/12/2026»).
  - On hire, list the person's other open applications with «Marcar como Descartado · Contratado en otra vacante», and
    notify their recruiters (bell).
  - Warn at capture if the person is Contratado within the last N days.

### R-3 · High · No recruiter home: the day's work lives in the recruiter's head
- **Screen:** `/mis-vacantes` (landing).
- **Evidence:**
  - Mónica's landing showed one *Cubierta* row and nothing to do.
  - Laura's showed her vacantes (later with the filled «Cajero» on top), with no «next action».
  - The bell mixes assignments, uploads and comments, with no read/unread styling.
  - HU-R2's «qué hay pendiente» has no screen. The previous inspection (§3) asked for the same.
- **Proposal:** a «Mi día» start page, or a panel on «Mis vacantes», with:
  - interviews today and tomorrow, each with its candidate and place;
  - documents «Entregado» waiting for review;
  - client comments without a reply;
  - candidates with no movement for 3 or more days, by stage;
  - vacantes about to go idle (the 7-day `OpeningIdle` rule already exists).

  Also default «Mis vacantes» to active statuses.

### R-4 · High · Notifications land on the wrong place and the page is stale
- **Screen:** bell → `/mis-candidatos/:id`, `/mis-vacantes/:id`.
- **Evidence:**
  - On Rodrigo's profile, clicking «Rodrigo Salinas Tapia subió Identificación oficial» did nothing visible; the
    «Documentos» tab showed «0 % · 0 de 6» until «Actualizar».
  - «El cliente comentó en HEB – Cajero» opens the vacante on «Pipeline», not «Comentarios del cliente».
- **Proposal:**
  - Deep-link each notification to its tab (`?tab=documentos`, `?tab=comentarios`) and refetch on arrival.
  - Better still, invalidate the open candidate or vacante when a notification about it arrives.

### R-5 · High · Interview logistics: a reschedule is silent; no reminders and no confirmation
- **Screen:** `/mis-candidatos/:id` → Entrevistas → «Editar entrevista».
- **Evidence:**
  - Moving Rodrigo's interview from 22/12 11:00 to 23/12 12:00 sent no email; his only email still says 22/12.
  - There is no reminder job and no way for the candidate to confirm.
  - D107 lists «a reschedule sends nothing yet» as known; hourly hiring loses 30–50 % to no-shows.
- **Proposal:**
  - Email on reschedule and on cancel.
  - Send a reminder the day before (the job framework exists).
  - Add a «Confirmo asistencia / No puedo ir» button in «Mi postulación» that the recruiter sees on the interview card.
  - Record «No se presentó» as a metric.

### R-6 · Med · The interview and the stage are two unconnected chores
- **Screen:** Kanban; interview panel.
- **Evidence:**
  - A drop on «Entrevista» does not open «Programar entrevista».
  - «Resultado: Asistió» does not offer Apto / No apto.
  - «No se presentó» does not offer Descartado.
  - Juan's interview stays «Pendiente» after his hire.
- **Proposal:**
  - Chain the actions: a drop on Entrevista opens the schedule panel, and saving a result proposes the next stage.
  - At hire, or when moving to No apto / Descartado, close pending interviews.

### R-7 · Med · The interview form does not fit the real interview
- **Screen:** «Programar entrevista».
- **Evidence:**
  - «Entrevistador» defaults to «Sin asignar» and lists only staff, so the client's store manager (Gabriela's request)
    cannot be recorded.
  - «Lugar» is free text although the client's «Sitios» exist.
  - «Asistió» is accepted for a future date.
- **Proposal:**
  - Default the interviewer to the signed-in user, and add «Con el cliente» plus a contact name.
  - Pick «Lugar» from the client's sites, with free text as a fallback.
  - Allow a result only once the date has passed.

### R-8 · Med · Reasons are free text everywhere
- **Screen:** No apto / Descartado dialogs; «Rechazar documento».
- **Evidence:** «Motivo*» is a free textarea in all three dialogs. SPEC §4.7 report 4 expects «drop-off per stage with
  motivo».
- **Proposal:** short catalogs plus «Otro»:
  - **No apto:** no cumple perfil, horario, zona, adeudo con el banco de pago, etc.;
  - **Descartado:** no se presentó, rechazó oferta, rechazado por el cliente, contratado en otra vacante, no contesta;
  - **Documento:** ilegible, vencido, no corresponde, incompleto.

### R-9 · Med · The recruiter cannot tell what the client sees
- **Screen:** `/mis-vacantes/:id` header and cards.
- **Evidence:** «HEB – Cajero» was not «Visible en el portal del cliente» until the owner switched it on. The recruiter's
  vacante header has no indicator, and neither do LOGÍSTICA CUMBRES or the Apto cards.
- **Proposal:**
  - Add a header badge: «Visible para el cliente (2 usuarios)», «Oculta al cliente» or «El cliente no tiene portal».
  - Mark cards whose name the client can see.

### R-10 · Med · The client is never emailed after the invitation
- **Screen:** n/a (emails).
- **Evidence:** the email log of the whole demo plus this pass holds only these subjects:
  - «Tu postulación», «Tu entrevista», «Revisa tu documento», «¡Felicidades! La empresa te contrató» (candidate);
  - «Tu acceso al Portal de clientes» (client contact);
  - «Tu acceso a Workforce Solutions» (staff).

  Nothing reaches the client when a candidate is presented, when the recruiter replies or when someone is hired. The
  recruiter phones the client to say «ya te presenté a Carlos».
- **Proposal:** a client email (or daily digest) for: new candidates presented, recruiter replies, hires with the start
  date. This needs an owner decision (D107 extension).

### R-11 · Med · Client feedback is per vacante, not per candidate
- **Screen:** portal vacante; admin «Comentarios del cliente».
- **Evidence:** Gabriela asked for an interview with Carlos in the vacante thread; Mónica answered in text and would
  then have to re-key it in Carlos's interview form. The portal card has no actions.
- **Proposal:**
  - Per-candidate client actions in the portal («Me interesa / Agendar entrevista / No me interesa + motivo») that
    reach the recruiter as a bell item on that candidate.
  - Keep the vacante thread for general talk.

### R-12 · Med · A candidate captured before the vacante had a leader stays «Sin reclutador»
- **Screen:** `/mis-candidatos/:id` header.
- **Evidence:** Carlos on «HEB – Cajero» read «Reclutador: Sin reclutador» after Mónica became líder, through the hire.
  SPEC §4.4 says candidates belong to a recruiter for her performance report.
- **Proposal:**
  - When a líder is first assigned, give the vacante's unowned candidates to her, or ask.
  - At least, show the vacante's líder instead of «Sin reclutador».

### R-13 · Med · Invitation control: «Reenviar» when nothing was sent; shown on closed applications
- **Screen:** `/mis-candidatos/:id` header.
- **Evidence:**
  - Adding «carlos.rangel@demo.test» in «Editar» sent nothing, and the button read «Reenviar invitación a Mi
    postulación» although no invitation had ever gone out.
  - The button is still shown for Juan, Descartado on that vacante.
- **Proposal:**
  - Label it «Enviar invitación» when none was sent, and offer to send it when an email is first saved.
  - Hide it on closed applications (Contratado, No apto, Descartado).
  - Move it out of the header into an actions menu.

### R-14 · Med · Side effects are invisible to the recruiter
- **Screen:** toasts after capture, interview, rejection and hire; «Historial».
- **Evidence:** «Rodrigo … agregado …», «Entrevista programada», «Documento rechazado» and «… 1 de 1 cubiertas» never
  say the candidate was emailed. «Historial» does not list the emails, nor document validations or rejections.
- **Proposal:**
  - End the toasts with «Le enviamos un correo a …».
  - Log the emails sent and the document decisions in «Historial».

### R-15 · Med · The board and tables do not fit a 1280 px screen
- **Screen:** Kanban; `/mis-vacantes`.
- **Evidence:**
  - Only Nuevo, Contactado and Entrevista are fully visible, with Apto cut off. This caused R-1.
  - Laura's «Mis vacantes» cuts «Contratados», «Prioridad», «Estatus» and «Días abierta».
- **Proposal:**
  - Narrower columns.
  - Collapse «No apto» and «Descartado» into a single «Cerrados» drop zone, or a menu action.
  - Fewer default table columns, or a sticky first column.

### R-16 · Med · Time metrics disagree
- **Screen:** candidate profile, vacante header, portal, Kanban card.
- **Evidence:**
  - After the hire with a start on 05/01/2027: «Días de proceso 17 días» on Carlos, while the vacante says «Días
    abierta · Menos de 1 día» and the portal «0 días abierta».
  - The card «7 d» is days since capture, not days in the stage.
- **Proposal:**
  - Measure time-to-hire to the day «Contratado» was set, and keep the start date apart.
  - Show «en esta etapa N d» on cards.
  - Use one wording for under a day everywhere («Menos de 1 día»).

### R-17 · Med · No duplicate warning by phone or email
- **Screen:** «Crear nueva persona».
- **Evidence:** the seed has two different people on 8110000101 and two on 8110000100, shown side by side in Laura's
  «Mis candidatos». Capture warns only on CURP/RFC (HU-A8), and phone-only WhatsApp leads are the norm.
- **Proposal:** when the phone or email matches an existing person, warn and offer «Usar esa persona».

### R-18 · Low · The bell's items are hard to scan
- **Screen:** bell.
- **Evidence:**
  - Re-uploads repeat «… subió Comprobante de domicilio» with no «volvió a subir».
  - Read and unread look identical.
  - No grouping by candidate or vacante.
- **Proposal:** bold the unread items, say «volvió a subir (antes rechazado)», and group by candidate.

### R-19 · Med · Document review is slow and the checklist overstates completeness
- **Screen:** `/mis-candidatos/:id` → Documentos.
- **Evidence:**
  - The eye icon leaves the app (new window, or the raw file in the tab).
  - «Validar» works without opening the file.
  - The reject dialog does not name the document.
  - «2 de 6 obligatorios entregados» counts unreviewed uploads.
  - The typed CURP and NSS do not satisfy the «CURP» and «Número de Seguro Social (IMSS)» rows.
- **Proposal:**
  - Preview in a side panel with Validar / Rechazar next to it.
  - Count only «Validado» toward completion, or show both numbers («2 entregados · 1 validado»).
  - Name the document in the reject dialog.
  - Decide whether a typed CURP or NSS can stand in for its document (§6).

### R-20 · Med · No way to nudge a candidate for missing documents
- **Screen:** Documentos tab.
- **Evidence:** there is no «Recordar documentos pendientes» and no automatic reminder; Juan and Carlos were hired with
  4 and 6 mandatory documents missing.
- **Proposal:**
  - Add a button that emails the candidate the list of pending documents, with a link to «Mis documentos».
  - Optionally, send a weekly automatic reminder while the application is open.

### R-21 · Low · Phone numbers are not actionable in the staff app
- **Screen:** «Datos personales», «Mis candidatos».
- **Evidence:** the admin app has no `tel:` or `wa.me` links, while the client portal makes the recruiter's phone a
  `tel:` link. The recruiter's main channel is WhatsApp.
- **Proposal:** «Llamar» and «WhatsApp» icons next to the phone.

### R-22 · Med · Nothing after the hire: start, guarantee and leftover candidates
- **Screen:** candidate profile and vacante after Contratado.
- **Evidence:**
  - No «¿Se presentó?» on or after the start date.
  - No guarantee period.
  - Remaining open candidates of a *Cubierta* vacante stay as they are.
  - The profile still offers «Programar entrevista» and document uploads, with no hint of what is still expected.
- **Proposal** (respecting D101, where the hire is the client's employee):
  - Add «Ingreso confirmado / No se presentó» after the start date. A no-show reopens the vacante, with the
    Administrador's D109 path.
  - Track an optional guarantee period per client.
  - On *Cubierta*, offer «Cerrar a los demás candidatos (Descartado · Vacante cubierta)».

### R-23 · Low · The lists are not work queues
- **Screen:** `/mis-vacantes`, `/mis-candidatos`.
- **Evidence:** *Cubierta* rows mix with open ones, with no default sort by urgency. «Mis candidatos» has no «última
  actividad» or «siguiente paso» column, and names are in capitals («SALINAS TAPIA RODRIGO»), as D111 keeps for tables.
- **Proposal:**
  - Default filter «Activas».
  - Sort by stage age.
  - Add a «Última actividad» column.

### R-24 · Low · A forbidden route redirects silently
- **Screen:** `/reportes` as Reclutador.
- **Evidence:** it lands on «Mis vacantes» with no message (also in the previous inspection §3).
- **Proposal:** a toast «No tienes acceso a esa sección».

### R-25 · Low · The capture form is missing small, standard fields and hints
- **Screen:** «Nuevo candidato».
- **Evidence:**
  - No hint that «Correo» triggers «Tu postulación» to the candidate.
  - No «Referido por» when «Fuente» is «Referido».
  - «Entrevistador» and «Fuente» lists have no «me» or «last used» default.
- **Proposal:**
  - A hint under «Correo»: «Le enviaremos su acceso a Mi postulación».
  - A conditional «Referido por» field.

### R-26 · Low · Application notes do not travel with the person
- **Screen:** profile «Notas».
- **Evidence:** Juan's new application at LOGÍSTICA CUMBRES shows «Sin notas.»; the HEB notes («Vive a 10 minutos…»)
  stay on the other application.
- **Proposal:** in «Otras postulaciones» (R-2), link or preview the other applications' notes, read-only, for staff
  who can see them.

### R-27 · Med · A candidate can be presented to the client before accepting the aviso
- **Screen:** stage menu → Apto; profile.
- **Evidence:**
  - Rodrigo could be moved to Apto before he ever signed in.
  - The profile has no «Aviso aceptado» indicator, nor «Entró a Mi postulación».
  - The aviso the candidate later reads says the client will see his name. LFPDPPP 2025 practice is a separate consent
    to transfer data to the client.
- **Proposal:**
  - Show «Aviso de privacidad: aceptado el …» or «pendiente» on the profile.
  - Warn at «Presentar al cliente» (R-1) when it is pending.
  - Decide with the owner whether to block (§6).

**What works well and should be kept:**
- the recruiter scope and its messages;
- reason dialogs on every exit;
- the hire warning that never blocks;
- D109's lock on Contratado;
- the client-comment bell to both líder and apoyo;
- the candidate seeing the interview;
- the shared registry (documents carried over);
- the recruiter's phone on the portal;
- the clear reply toggle («Respuesta visible para el cliente / Nota interna»).

### Pass 2 verification

Pass 2 re-ran the five High findings on a fresh **fin** restore, with a new vacante «HEB – Acomodador de mercancía»
(Mónica líder, Laura apoyo) and a new candidate, Sofía Garza Leal.

| Finding | Result | Evidence (pass 2) |
|---|---|---|
| R-1 | **Reproduced** | From the stage menu, «Nuevo ▾ → Mover a Apto» moved Sofía with only the toast «Sofía Garza Leal → Apto». The portal showed her full name, «Sueldo ofrecido» and «Documentos: 75 %» on the next reload. The owner's menu behaves the same as the recruiter's. |
| R-2 | **Reproduced** | Sofía was hired at HEB at 16:35. At 16:41 Laura searched «Garza Leal»: the result read only «GARZA LEAL SOFÍA · 8119990042», and saving sent Sofía «Tu postulación: LOGÍSTICA CUMBRES – Ayudante general». Mónica got no notice. |
| R-3 | **Reproduced** | Mónica's landing was the «Mis vacantes» table: two rows, one *Cubierta*, and no next action. Her bell held 9 upload lines for Sofía (one per upload and re-upload), mixed with assignments and comments. |
| R-4 | **Reproduced** (comment half) | Laura's «El cliente comentó en HEB – Acomodador de mercancía» opened `/mis-vacantes/:id` with the «Pipeline» tab selected. |
| R-5 | **Reproduced** | Laura scheduled 22/12 11:00 («Tu entrevista: …» sent), then changed it to 23/12 12:00 («Entrevista actualizada»). No email followed. «Mi postulación» showed the new time. |

**Corrections to pass 1:**
- **Upload bells (§2 table, «Document uploaded → líder and apoyo»; §3.1) are wrong.** The bell goes only to the
  recruiter who owns the application (`CandidateDocumentListener` notifies `Candidate.RecruiterId`), not to the vacante's
  apoyo. Laura, apoyo on the Acomodador vacante, got none of Sofía's 9 uploads; Mónica (owner) got all of them. A
  candidate captured «Sin reclutador» (R-12) therefore produces **no upload bell at all**.
- **Upload bells continue after the hire.** Mónica got «Sofía Garza Leal subió Carta de antecedentes no penales» after
  Sofía was Contratado. It is not wrong, but R-22 should mention it.
- **«Visible en el portal del cliente» defaults to on for a new vacante** (`visibleToClient ?? true`). Pass 1's «HEB –
  Cajero» was hidden because of seed data. R-9 still stands: nothing in the recruiter's header says so.

---

## 6. Open questions

1. **Apto as disclosure.** Should «Apto» require a confirmation, a summary for the client, and the candidate's accepted
   aviso? Or should it be split into «Apto (interno)» and «Presentado al cliente»? (R-1, R-27) — **Answered: Apto stays
   one stage and never blocks; the client sees the name only with the candidate's transfer consent in the versioned aviso
   («Pendiente de autorización del candidato» until then), and staff see a chip and a warning (PLAN D128, D129, D130).**
2. **Client emails.** May the platform email the client contact about new presentations, replies and hires, or only a
   daily digest? Today it sends nothing after the invitation. (R-10)
3. **Client feedback per candidate.** Should the portal get «Me interesa / Agendar entrevista / No me interesa»
   actions? Does that conflict with «read-only» in SPEC §4.6? (R-11)
4. **Interviews with the client.** Who interviews in practice, the agency or the client's manager? Should «Entrevistador»
   allow a client contact, and should «Lugar» come from the client's sites? (R-7) — **Answered: yes, «Con el cliente» with an optional contact of that client, and «Lugar» from its sites with free text (PLAN D140).**
5. **Reschedule and reminders.** D107 left «a reschedule sends nothing yet». Is the next step an email on reschedule,
   a reminder the day before, and candidate confirmation? (R-5)
6. **One person, many applications.** When a person is hired, should their other open applications be closed
   automatically, offered for closing, or left alone with a notice? May a recruiter see another recruiter's notes on
   the same person? (R-2, R-26) — **Answered: offered for closing, and their recruiters get a bell either way; another application's stage and recruiter are shown, its notes are not (PLAN D148).**
7. **Recruiter attribution.** Who owns a candidate captured while the vacante had no leader? (R-12) — **Answered: the líder named later; existing ones were backfilled (PLAN D149).**
8. **After the hire.** Does the owner want start confirmation and a guarantee period per client, given D101? Who
   collects the documents still missing after a hire, if anyone? (R-20, R-22) — **Answered: start confirmation yes («¿Se presentó?»), no guarantee period until client contracts define one; the recruiter keeps asking, and the client sees the missing names (PLAN D150).**
9. **Typed data vs documents.** Does a typed and validated CURP or NSS satisfy the «CURP» and «Número de Seguro Social
   (IMSS)» rows, or is the official proof always required? (R-19) — **Answered: the official proof is always required; a
   typed CURP or NSS is only format-checked (PLAN D125).**
10. **Reason catalogs.** Which fixed reasons for No apto, Descartado and document rejection does the owner use today in
    his Excel? (R-8) — **Answered: start from a proposed list, editable in Catálogos (PLAN D147).**
11. **Privacy of the registry.** May any recruiter see the full CURP of any person in the registry search, or only
    their own candidates'? (R-2 evidence) — **Answered: the full CURP, to any recruiter, no masking (PLAN D126).**
12. **Metrics.** Is «días de proceso» meant to end at the hire decision or at the start date? (R-16) — **Answered: at the hire decision; the start date is a separate figure (PLAN D149).**
13. **Closing the loop with the candidate (pass 3).** May the platform send a short, neutral email when an application
    closes (Descartado, No apto, vacante cancelada), and a notice when a vacante is paused? (E-4, E-12; D107) — **Answered: yes for No apto and Descartado (PLAN D151; a cancelled vacante already had one, D118); a pause stays silent.**
14. **A recruiter who leaves (pass 3).** When a recruiter is deactivated, who inherits her vacantes and candidates by
    default: the Administrador who deactivates her, the apoyo, or a person chosen each time? (E-3) — **Answered: a person
    chosen each time, the only apoyo preselected (PLAN D122).**
15. **WhatsApp (pass 3).** Is templated two-way WhatsApp, out of v1 in the SPEC, the next channel after email? (§11.3) —
    **Answered: no; only `wa.me` and `tel:` links (PLAN D127).**

---

## 7. Pass 2 — Client and Administrador

**Date and environment:** 2026-12-19, guided-demo stack, restored to **fin** at the start and again at the end
(`npm run demo:restore -- fin`), so none of the pass 2 data remains. Viewport 1024 × 768 for admin and 1211 × 908 /
390 × 844 for the portal.

**Accounts:** `edgar@demo.test` (owner, all grants), `carla.reyes@demo.test` (Administradora, Reclutamiento only),
`laura.trevino@demo.test` and `monica.soto@demo.test` (to check what the setup produces for them),
`gabriela.villarreal@demo.test` (HEB portal) and a new fictitious candidate, **Sofía Garza Leal**
(`sofia.garza@demo.test`).

**What was built, end to end:** document type «Constancia de situación fiscal» (`CSF`, 90 days, later 10); candidate
template «Candidato — operativo con antecedentes» (INE, CURP, NSS and «Carta de antecedentes no penales» obligatorios;
CSF and comprobante opcionales); benefit «Comedor subsidiado»; vacante «HEB – Acomodador de mercancía» (2 plazas,
$10,200, «Vales de despensa» + «Comedor subsidiado», BBVA, Alta, Mónica líder, Laura apoyo, visible in the portal);
Sofía captured, documents uploaded and reviewed, moved to Apto, a client comment and reply, hired; a new recruiter
(Pedro Ramírez Tovar) and a new HEB portal contact (Jorge Salazar Ibarra) invited; all six reports run and exported.

### 7.1 Client journey

**Invitation and sign-in.** The invitation subject is «Tu acceso al Portal de clientes» (D102). Sign-in is by email
link: «Te enviamos un enlace a gabriela.villarreal@demo.test. Ábrelo en este dispositivo para entrar.» The link lands on
«Mis vacantes» in one step. Sign-out from the account menu returns to «Entrar». It works, and it is the right weight for
a client who comes in once a week.

**«Mis vacantes».** One card per visible vacante: title, status chip, «N de M contratados · N días abierta»,
«Responsable: Mónica Soto · 8115550142» and five stage counters (Nuevo, Contactado, Entrevista, Apto, Contratado; No
apto and Descartado are hidden on purpose). At 390 px the cards and counters fit without horizontal scroll. Good.
- The client cannot see **what she ordered**: no sueldo, horario, prestaciones, plazas by site, documents required or
  observaciones. «Vales de despensa» and «Comedor subsidiado» appear only in the staff app (C-4).
- There is no «Solicitar vacante» or «Pedir otra plaza»: every new job order arrives by phone or WhatsApp (C-6).
- A new vacante appeared in the portal at once, because «Visible en el portal del cliente» is on by default. The admin
  did nothing to publish it and was not told it is now public (A-11).

**Vacante detail, before Apto.** Candidates are «S. G. · Bolsa de trabajo · capturado el 19/12/2026 · Nuevo», with
the hint «Los nombres aparecen cuando el candidato es Apto; antes solo se muestran sus iniciales.» Correct per SPEC
§4.6.

**After Apto.** «Sofía Garza Leal · Apto · Sueldo ofrecido: $ 10,200.00 MXN · Documentos: 75 %». The card has no
actions and opens nothing: no CV, no summary from the recruiter, no interview proposal (C-1).
- The **75 %** counted four files nobody had validated: a blank PDF as CURP, a 200 × 120 px PNG as INE, and the INE PDF
  uploaded as NSS. The client sees «documents 75 %» as a quality signal, and it is not one (A-3).
- The client got **no email and no notice** that a candidate was presented (R-10 confirmed). The portal has no bell at
  all (C-2).

**Comments.** Gabriela wrote «Sofía nos interesa. ¿Puede entrevistarse el lunes a las 10:00 en la tienda de
Guadalupe?».
- The comment posts with no toast and no «Le avisamos a Mónica Soto».
- The empty state reads «Escribe aquí a la responsable o el responsable de la vacante» (Low; D112 already gives
  «Responsable»).
- The owner's reply showed in the portal as «Edgar Rodríguez · 16:35» on reload. No email reached Gabriela.
- «Comentarios» (the second tab) is a flat list across vacantes, newest first, with «Tú» for her own. It has no unread
  marker and no «sin respuesta» filter.

**After the hire.** «Sofía Garza Leal · Contratado · Fecha de ingreso: 19/12/2026 · Sueldo ofrecido: …». The documents %
disappears (D105). The vacante shows «1 de 2» and stays *En proceso*.
- The client is not told the hire happened (no email, no bell).
- The start date defaulted to the day of the hire, and the owner saved it unchanged (A-12).
- Nothing tells the client that the hire still lacks «Carta de antecedentes no penales» (rejected). For a role where the
  client required it, this is the one fact she needs before the start date (C-5).

**What she cannot see (checked):**
- a hidden vacante of her own client («HEB – Cajero») by URL;
- another client's vacante («DISTRIBUIDORA NORTE – Operador de montacargas») by URL.

Both answer «La vacante no existe o no está disponible en el portal.» Correct, and it does not reveal which case
applies. She never sees documents, phone or email of candidates, nor the internal sexo/edad.

**Account menu.** Name, «Tema» (Claro / Oscuro / Automático) and «Cerrar sesión». At 1211 px the theme toggle is cut at
the right edge («Au…») (Low, C-8). The menu does not show her company (HEB) or her email.

**Comparison with an agency client portal** (research: Zoho Recruit / Bullhorn-style submittal portals):

| Capability | Standard portal | Ours |
|---|---|---|
| Submittal with a summary or CV | Yes; the client reviews each candidate | Name, source, salary and docs % only |
| Per-candidate feedback (interesa / no interesa + reason) | Yes, structured; it feeds rejection reasons | No; one free comment thread per vacante |
| Interview request or approval | Client proposes or accepts slots | Free text in the thread; the recruiter re-keys it (R-11) |
| Notifications to the client | Email on submittal, interview and hire | None after the invitation |
| New job order from the portal | Common | No |
| Job order terms visible (pay, shift, benefits, documents) | Yes | No |
| Hire and start confirmation | Yes, with the guarantee period | Start date only (D105) |
| Several contacts per client, by site | Yes, often scoped by site | Every contact sees every visible vacante of the client |

### 7.2 Administrador setup: new requirements and benefits

**Document types** (`Catálogos → Tipos de documento → Agregar`). The form has Clave, Nombre, «Vence», «Vigencia
predeterminada (días)» with the hint «Solo si vence; vacío = se captura la fecha», Orden and Activo. Obligatorio /
opcional is not set here but per template, which is the right model.
- Both example types already exist in the seed: «Constancia de situación fiscal» (`RFC`, no validity) and «Carta de
  antecedentes no penales» (`ANTECEDENTES`, «Fecha de vencimiento»).
- Creating a second «Constancia de situación fiscal» (`CSF`, 90 days) **was accepted**: the list then had two rows with
  the same name, and so did every template editor, the candidate checklist and «Documentos por vencer». Benefits, by
  contrast, refuse a duplicate («Ya existe una prestación con ese nombre.», case-insensitive) (A-5).
- «Orden» defaults to 0, so the new type jumped to the top of every checklist, above INE (Low).
- «vacío = se captura la fecha» is not true: **no screen captures an expiry date**. The upload helper always sends
  `expiresAt: null` (`libs/ui/src/upload-document.ts`), for candidates and for staff. Types with «Fecha de vencimiento»
  (INE, antecedentes) never get one, so they never reach «Documentos por vencer» (A-1).
- A fixed validity is counted **from the upload date**, not from the document's issue date (`(r.IssuedAt ?? today)`,
  and `issuedAt` is always null). A comprobante issued three months ago and uploaded today reads «vence 19/03/2027»
  (A-2).

**Templates** (`Plantillas de documentos → Agregar`). Nombre, Para (Candidatos), «Plantilla predeterminada» and one
«No se pide / Opcional / Obligatorio» select per document type.
- 14 selects in one column; the two «Constancia de situación fiscal» rows cannot be told apart.
- The dropdown is narrow («No se / pide» wraps) and, after a fast second click, two option lists stacked on top of each
  other (Low).
- Escape on a select closed the select **and** asked «¿Descartar los cambios?», a good guard but a surprise.
- «Estado de cuenta o carátula CLABE» is offered to the owner for a **candidate** template, although D102 says nothing
  payroll reaches a candidate (D108 hides it only from recruiting-only staff) (Low, A-13).
- Saved: «Candidato — operativo con antecedentes · Candidatos · 4 · 2 · No».

**Benefits** (`Prestaciones → Agregar`): Nombre, «Marcada de entrada en una vacante nueva», Activo. «Vales de despensa»
already exists; «vales de despensa» was refused as a duplicate; «Comedor subsidiado» was created.
- No amount or description (vales: $ per month; comedor: subsidised %). The candidate and the client never see benefits
  anyway (C-4).
- **«Marcada de entrada en una vacante nueva» does nothing.** IMSS and «Prestaciones de ley» are «Predeterminada: Sí»,
  but «Nueva vacante» opened with no benefit selected. The vacante form builds its list from names only and never reads
  `isDefault` (`opening-panel.ts`) (A-4).

**New vacante** (`Vacantes → Nueva vacante`), about 20 fields in one panel. It saved and opened the vacante at once with
the header «Abierta · Prioridad Alta · Guadalupe · Líder: Mónica Soto». Good.
- «Puesto» is free text; the «Puestos» catalog is not offered as a suggestion (Low).
- No site («Sitio») field, although HEB has «Monterrey Centro» (pass 1 §4).
- Only the líder is chosen here; apoyo needs «Asignar reclutador» afterwards. That panel is good: «Apoyo / Líder»
  toggle, workload per recruiter («2 vacantes»), and the header then reads «Líder: Mónica Soto · Apoyo: Laura
  Treviño». Both got «Te asignaron … como líder/apoyo».
- «Documentos requeridos» lists «Plantilla predeterminada / Candidato — estándar / Candidato — operativo con
  antecedentes», and the vacante's «Documentos requeridos» tab then lists the six rows with Obligatorio / Opcional.
  Clear.
- «Visible en el portal del cliente» is the last field, already on. Neither the vacante header nor the client's
  «Vacantes» tab says whether a vacante is public (A-11, R-9).

**Capture.** «Nuevo candidato» from the vacante; the vacante is preselected with «Solicitadas 2 · Contratadas 0 ·
Reclutador Mónica Soto».
- «Sueldo ofrecido» is not prefilled from the vacante's $10,200 (Low).
- The toast «Sofía Garza Leal agregado a …» uses the masculine form for every candidate (Low, A-14).
- Sofía got «Tu postulación: HEB – Acomodador de mercancía».
- On first sign-in she read the aviso and accepted it. Her checklist showed exactly the template: 6 rows, «0 de 4
  obligatorios entregados». The order follows the catalog («Orden»), so optional rows sit between mandatory ones and the
  new «Carta de antecedentes» is last.

### 7.3 Documents: upload and review behaviour

| # | Case | Who | Expected | Actual | OK? |
|---|---|---|---|---|---|
| 1 | Valid PDF (INE) | candidate | Upload, «Entregado», recruiter notified | Progress bar, «Entregado», toast «Identificación oficial (INE/IFE): entregado. Lo revisaremos y te avisaremos si hace falta algo.»; Mónica's bell «Sofía Garza Leal subió …» | Yes |
| 2 | INE (type with «Fecha de vencimiento») | candidate | Ask for the expiry date | Not asked. Staff «Validar» did not ask either; the INE never shows «vence …» | **No** (A-1) |
| 3 | `.txt` file | candidate | Refused before upload | «Sube un PDF, JPG o PNG.» (the toast does not name the row) | Yes |
| 4 | Text file renamed `.pdf` | candidate | Refused | «El archivo no es un PDF, JPG o PNG válido; vuelve a guardarlo o tómale una foto.» (content checked) | Yes |
| 5 | 11 MB PDF | candidate | Refused | «El archivo debe pesar como máximo 10 MB.» | Yes |
| 6 | Blank one-page PDF as CURP | candidate | Accepted, caught at review | Accepted, counted as delivered at once (50 % → 100 %) | Yes, but see A-3 |
| 7 | Two uploads at once | candidate | Queue or allow | Other rows' inputs are disabled while one uploads | Yes |
| 8 | Fixed-validity type (comprobante, 90 days) | candidate | Expiry from the issue date | «vence 19/03/2027» = upload date + 90 | **No** (A-2) |
| 9 | Replace before review («Subir otra vez») | candidate | Replace | Replaced silently; a second «subió CURP» bell | Yes |
| 10 | Staff validates | owner | «Validado» | «Documento validado», row «Validado»; no preview needed | Yes (R-19 stands) |
| 11 | Staff rejects with reason (×2) | owner | Candidate told why | «Rechazar documento · Motivo», row shows the reason; two separate emails «Revisa tu documento: CURP» and «… Carta de antecedentes no penales», 8 s apart | Yes; one email per document (Low) |
| 12 | Staff «Reemplazar» (NSS) | owner | Staff file replaces it | «Número de Seguro Social (IMSS) entregado»; stays «Entregado» (staff must still validate their own upload); no bell | Yes |
| 13 | Re-upload after a rejection | candidate | Back to review, reason cleared | Row «Entregado», reason gone, bell «subió CURP» again (no «volvió a subir») | Yes (R-18) |
| 14 | **Replace a «Validado» document** | candidate | Warn, or keep the validated file until review | «Subir otra vez» on the validated INE took a 391-byte PNG with no warning; the validation was lost and the row went back to «Entregado» | **No** (A-6) |
| 15 | Upload after the hire | candidate | Accepted; the candidate knows whether anyone will look | Accepted with «Lo revisaremos y te avisaremos si hace falta algo»; Mónica got a bell | Partly |
| 16 | Reject after the hire | owner | Candidate told | No email (D107: only open applications); the staff toast «Documento rechazado» does not say so, and the candidate was just promised «te avisaremos» | **No** (A-7) |
| 17 | Expired document | — | Shown as «Vencido» | Cannot be produced: no screen sets an expiry date or an issue date (cases 2 and 8) | Not testable (A-1) |
| 18 | Near expiry: CSF set to 10 days, staff upload | owner | Listed in «Inicio → Documentos por vencer» | «GARZA LEAL SOFÍA · Constancia de situación fiscal · 29/12/2026»; the row links to her **latest** application, whose template does not include that type, so the document cannot be found there | Partly (A-8) |
| 19 | A second application for the same person | Laura | The candidate knows which checklist is which | «Mis documentos» showed only the new vacante's template (11 rows, «4 de 6»), with no vacante name; the HEB template's rows were gone from her view | **No** (A-9) |

**Checklist percentages across the three apps, at the same moment:**

| Moment | Admin | Candidate app | Client portal |
|---|---|---|---|
| Six uploads, none reviewed | 100 % · 4 de 4 | 100 % · 4 de 4 | (Nuevo: not shown) |
| INE validated, CURP and antecedentes rejected | 50 % · 2 de 4 | 50 % | — |
| After her re-uploads (CURP blank PDF, INE replaced) | 75 % | 75 % | Apto: «Documentos: 75 %» with **0** validated |
| Hired, antecedentes rejected | 75 % · 3 de 4 | 75 % | Hidden (D105) |

The three apps agree. The number they agree on is «delivered», not «approved», and only the client is never told the
difference.

**Emails in the whole run** (subjects only): «Tu postulación» ×2, «Revisa tu documento» ×2, «¡Felicidades! La empresa
te contrató», «Tu entrevista» (Sofía); «Tu acceso a Workforce Solutions» (Pedro); «Tu acceso al Portal de clientes»
(Jorge). None to Gabriela. None for the reschedule, the post-hire rejection or the expiring document.

**The bell:**
- Mónica (owner of Sofía's application) got one line per upload: 9 for one candidate in four minutes.
- Laura (apoyo) got none, and Edgar (owner) and Carla get nothing at all about recruiting activity.
- In «Ver como reclutador» the bell stays the Administrador's own (A-10).

### 7.4 Admin areas

**Usuarios.** One table for everyone: Nombre, Correo, Rol, Cliente, «Verificación en dos pasos», «Último acceso»,
Activo.
- At 1024 px «Último acceso» and «Activo» are cut off. There is no search or role filter, and staff and client contacts
  are mixed (Low).
- **Invite:** Nombre, Correo, Celular («10 dígitos; lo ven sus clientes y candidatos»), Rol.
  - Administrador adds «Permisos» (nine) and «Solo para el cliente (opcional)».
  - Cliente adds the client.
  - «81-1555-0199» was refused with the generic «Revisa este campo.» and the hint disappeared (A-15).
  - With digits only: «Invitación enviada a pedro.ramirez@demo.test» and the email «Tu acceso a Workforce Solutions».
- **Edit:** «Acceso: Reclutamiento — las vacantes que le asignen», Activo, «Requerir verificación en dos pasos»,
  «Reenviar invitación», «Restablecer verificación en dos pasos», «Desactivar usuario». Complete and clear.
- **MFA column:** «Activa» for the presenter only, «No activada» for the rest, «—» for client contacts. Laura reads
  «Invitación pendiente» in «Último acceso» because of the seed, though she works daily in the demo.

**Reclutadores.** One card per recruiter: «N vacantes asignadas», «Presentados», «Contratados», «Conversión».
- **«Presentados» counts every captured candidate, not those presented to the client.** Mónica: 3 «presentados», 3
  contratados, 100 %. The API has a separate `CandidatesSuitable` (Apto) that the card does not show (A-16).
- Pedro, never signed in, has a card like the others, with no «Invitación pendiente» badge.
- The detail page shows email and phone, «Asignar vacante», «Ver como reclutador», and the assigned vacantes with rol,
  fecha, estatus, días and «Quitar». Good.
- **«Ver como reclutador»** switches to her menu with the banner «Viendo como Mónica Soto · estás cubriendo su trabajo;
  lo que hagas queda registrado a tu nombre. · Salir». Clear. But the bell stays the Administrador's («Sin avisos.»),
  so the person covering never sees her pending uploads and client comments (A-10). «Salir» reloads the app.

**Clientes.** A list (Cliente, Razón social, Zona, Contacto principal, Vacantes abiertas, Cubiertas, Días promedio,
Estatus) and a detail page with Vacantes, Contactos and Sitios tabs.
- **Contacts:** Nombre, Puesto, Correo, Celular, «Contacto principal».
  - A contact with an email shows «Invitar al portal» → «¿Invitar al portal? … solo con las vacantes de este cliente» →
    «Invitación enviada …», then «Con acceso al portal».
  - After that there is no «Quitar acceso» on the card, and the delete icon disappears. Access is revoked only from
    Usuarios (Low).
  - The name field accepted «Jorge Salazar IbarraGerente de tienda Guadalupejorge.salazar@demo.test» (an email inside a
    name), shown as «Sin datos de contacto» (Low).
- **Sites:** «Monterrey Centro · Monterrey · CP 64000». Not used by vacantes or interviews (pass 1 R-7).
- **The Vacantes tab** does not mark which vacantes are visible in the portal: «HEB – Cajero» is hidden from Gabriela,
  and nothing here says so (A-11).
- **Deactivate:** «Editar cliente» → «Activo» off → «Guardar» gave only «Cliente actualizado».
  - There was no warning that HEB has 2 open vacantes and 2 portal users.
  - Gabriela kept full portal access, and her vacantes stayed *En proceso*.
  - The client disappears from «Nueva vacante» (correct) and reads «Inactivo» in the list.
  - (A-17.) Re-activated afterwards.

**Reportes** (owner). Six reports share one filter bar: Cliente, Reclutador, «Este mes / Trimestre / Año en curso»,
Desde / Hasta, plus «Exportar Excel» and «Exportar PDF».
- **Rendimiento por reclutador:** grouped by recruiter, with a row per vacante: Presentados, Aptos, Contratados,
  Conversión, Días para cubrir. The Acomodador vacante appears under Laura with zeros, because the
  counts follow the candidate's owner, not the vacante's team.
- **Resumen:** KPI tiles «+N vs rango anterior», with «Rango anterior: 13/01/2025 – 31/12/2025» (an equal-length window
  ending yesterday, not the same period last year; confusing for «Año en curso») (Low). «Abiertas 0 / En proceso 4»,
  while «Inicio» says «Vacantes abiertas 4»: one word, two meanings (Low).
- **Vacantes abiertas y envejecimiento:** per vacante, stage counters, «Último movimiento», «Sin actividad» after 7 days.
  Useful.
- **Embudo por etapa:** entered, advanced, lost and days per stage, plus «Motivos de pérdida». The reasons are the free
  texts, one row each (R-8).
- **Fuentes de reclutamiento:** «Días promedio a contratación» mixes «2.5» (no unit) with «Menos de 1 día» (Low).
- **Vacantes por cliente:** «Headcount solicitado», «Fill rate» (English in an es-MX screen) and «Candidatos
  presentados», which again means captured (A-16).
- **Filter:** Cliente = HEB re-ran the report at once.
- **Exports:** both «Exportar Excel» and «Exportar PDF» produced a file («Vacantes por cliente 2026-01-01 a
  2026-12-19.pdf generado»), served from the bucket with a download name. Good.

**Catálogos as Carla (D108).**
- **Hidden, as D108 says:** «Días festivos», the «Empleado — expediente» template, «Estado de cuenta o carátula CLABE»
  in «Tipos de documento», and the SPEI and bulk-file columns of «Bancos».
- **Still shown:** «Contrato firmado», a payroll-side document (Low).
- **Carla's menu:** Inicio, Vacantes, Candidatos, Reclutadores, Clientes, Catálogos. «Inicio» has no payroll tiles. Good.
- **Routes she lacks:** `/usuarios`, `/reportes` and `/personal` land on «Inicio» with no message (R-24).
- **«Invitar reclutador»** is correctly hidden.
- **«Invitar al portal» on a client contact is shown to her.** After the confirmation dialog it fails with «No tienes
  permiso de «Usuarios». Pídelo al administrador.» (A-18).

### 7.5 Findings (pass 2)

Severity as in §1. For the client, **High** means the client is misinformed or must leave the portal to act.

#### C-1 · High · The portal is read-only at the moment the client must decide
- **Route:** portal `/vacantes/:id`, candidate card.
- **Evidence:**
  - At Apto, Sofía's card showed name, source, salary and «Documentos: 75 %», with no click, summary, CV or action.
  - Gabriela could only type in the vacante thread («Sofía nos interesa. ¿Puede entrevistarse el lunes…?»).
  - Standard agency portals let the client mark a submittal «Me interesa / No me interesa + motivo» and request an
    interview.
- **Proposal:**
  - Add per-candidate actions: «Me interesa · Agendar entrevista · No me interesa (motivo)».
  - Send each as a bell to the candidate's recruiter.
  - Feed «No me interesa» reasons into Embudo's «Motivos de pérdida».
  - Optionally add the recruiter's short presentation (R-1). This is the same change as R-11, seen from the client.

#### C-2 · High · The client is never told anything happened
- **Route:** portal (no bell); email log.
- **Evidence:**
  - Gabriela received no email for Apto, the reply to her comment or the hire.
  - The portal has no bell and no «nuevo» marker. Over the whole run, her only email was the invitation (R-10).
- **Proposal:**
  - A daily digest to the client contact: new presented candidates, replies and hires with start date (owner decision,
    §6 Q2).
  - In the portal, an unread badge on «Comentarios» and «Nuevo» chips on cards changed since the last visit.

#### C-3 · Med · «Documentos: N %» shows unreviewed uploads to the client
- **Route:** portal candidate card (Apto).
- **Evidence:** «Documentos: 75 %» while 0 of 4 mandatory documents were validated (a blank PDF as CURP, a small PNG as
  INE).
- **Proposal:** show «validados» to the client («2 de 4 validados»), or hide the number until the first validation. It
  pairs with A-3.

#### C-4 · Med · The client cannot see the terms of her own job order
- **Route:** portal `/vacantes/:id`.
- **Evidence:** sueldo, horario, prestaciones («Vales de despensa», «Comedor subsidiado»), banco de pago, documentos
  requeridos and observaciones are only in the staff app. The client cannot check that the agency understood the
  order.
- **Proposal:** a «Datos de la vacante» card in the portal with the client-safe fields (never sexo/edad, which are
  «Solo interno»).

#### C-5 · Med · After a hire the client loses sight of missing documents
- **Route:** portal card after Contratado (D105).
- **Evidence:** Sofía was hired with «Carta de antecedentes no penales» rejected. The hire dialog said «Faltan 1
  documento obligatorio por entregar». The portal shows only «Fecha de ingreso».
- **Proposal:** on a Contratado card, show «Pendiente: Carta de antecedentes no penales» (type names only, never the
  files), so the client can hold the start. Owner decision against D105.

#### C-6 · Low · No job order from the portal
- **Route:** portal «Mis vacantes».
- **Evidence:** there is no «Solicitar vacante» or «Pedir más plazas». Job orders arrive outside the app, and «Fecha de
  solicitud» is typed by staff.
- **Proposal:** a short request form (puesto, plazas, sitio, horario, sueldo) that creates a vacante in «Abierta» for
  the Administrador to complete.

#### C-7 · Low · Comments give no feedback and have no unread state
- **Route:** portal comment box; «Comentarios».
- **Evidence:**
  - «Enviar» posts with no toast and no «Le avisamos a Mónica Soto».
  - The list has no unread marker or reply status.
  - The empty state says «a la responsable o el responsable».
- **Proposal:**
  - Toast «Enviado a Mónica Soto».
  - A «Respondido / Sin respuesta» chip.
  - Use the responsable's name in the empty state.

#### C-8 · Low · Account menu clipped and anonymous
- **Route:** portal account menu at 1211 px.
- **Evidence:** «Claro / Oscuro / Au…» is cut at the right edge. The menu shows the name but not the client (HEB) or
  the email.
- **Proposal:** anchor the menu inside the viewport, and add «HEB · gabriela…@…».

#### A-1 · High · Expiry dates are never captured
- **Route:** candidate «Mis documentos», staff «Documentos»; `libs/ui/src/upload-document.ts`.
- **Evidence:**
  - The catalog says «vacío = se captura la fecha», and INE and «Carta de antecedentes no penales» are «Fecha de
    vencimiento» types.
  - No screen asks for a date: the upload always sends `expiresAt: null`, and «Validar» asks nothing.
  - The INE never shows «vence …». INE and antecedentes never reach «Documentos por vencer», and nothing can ever be
    «Vencido».
- **Proposal:**
  - For types with «Vence» and no default, ask «Vigente hasta» at upload, or at least at «Validar», and require it
    before validating.
  - Show «Vencido» in red in the three apps, and count an expired document as missing.

#### A-2 · Med · Fixed validity is counted from the upload, not from the document
- **Route:** `DocumentEndpoints.cs` (`(r.IssuedAt ?? today).AddDays(days)`); comprobante row.
- **Evidence:** the comprobante uploaded on 19/12 reads «vence 19/03/2027» whatever its issue date, because `issuedAt`
  is always null. A three-month-old comprobante gets a fresh 90 days.
- **Proposal:** ask «Fecha de emisión» for types with a fixed validity, at upload or validation, and compute from it.

#### A-3 · Med · «Entregado» counts toward completion everywhere
- **Route:** admin, candidate app, portal.
- **Evidence:**
  - Six unreviewed uploads gave «100 % · 4 de 4 obligatorios entregados» in admin and the candidate app.
  - The portal showed 75 % with none validated, including a blank PDF.
  - The hire dialog counts only missing files, never unreviewed ones (R-19 from the admin side).
- **Proposal:**
  - Show two numbers in admin: «4 entregados · 1 validado».
  - Show «validados» in the portal (C-3).
  - Make the hire warning list both «faltan» and «sin revisar».

#### A-4 · Med · Default benefits are ignored
- **Route:** «Nueva vacante» → Prestaciones; `opening-panel.ts`.
- **Evidence:** IMSS and «Prestaciones de ley» are «Predeterminada: Sí» («Marcada de entrada en una vacante nueva»),
  yet the panel opened with nothing selected. The form never reads `isDefault`.
- **Proposal:** preselect the default benefits when creating, not when editing. Add a test.

#### A-5 · Med · Duplicate document-type names are accepted
- **Route:** «Tipos de documento → Agregar».
- **Evidence:**
  - A second «Constancia de situación fiscal» (`CSF`) was saved next to `RFC`.
  - The template editor, the candidate checklist and «Documentos por vencer» then showed two identical names.
  - Benefits refuse the same mistake.
- **Proposal:** refuse a duplicate name, case- and accent-insensitive, with «Ya existe un tipo de documento con ese
  nombre», as for benefits. Show the clave in the template editor.

#### A-6 · Med · A candidate can overwrite a validated document without warning
- **Route:** candidate «Mis documentos» → «Subir otra vez» on a «Validado» row.
- **Evidence:** Sofía replaced her validated INE with a 391-byte PNG. The validation was lost, the row went back to
  «Entregado», and the recruiter got one more «subió …» line with no «reemplazó un documento validado».
- **Proposal:**
  - Hide «Subir otra vez» on validated rows, or confirm «Ya validamos este documento; ¿quieres reemplazarlo?».
  - Keep the validated version until the new one is reviewed.
  - Say «reemplazó (antes validado)» in the bell.

#### A-7 · Med · Rejections after the hire reach no one
- **Route:** staff «Rechazar» on a Contratado application; candidate upload toast.
- **Evidence:**
  - After the hire, Sofía uploaded antecedentes and was told «Lo revisaremos y te avisaremos si hace falta algo».
  - The owner rejected it («El PDF está en blanco.»): no email (D107 writes only to open applications), and the toast
    «Documento rechazado» does not say so.
- **Proposal:**
  - Either email post-hire rejections of the hire's own template (owner decision on D107), or say in the staff toast
    «No se envió correo: la postulación ya está cerrada».
  - In both cases, drop «te avisaremos» from the candidate toast on closed applications.

#### A-8 · Med · «Documentos por vencer» lands on the wrong application
- **Route:** «Inicio → Documentos por vencer».
- **Evidence:** the CSF row linked to `/candidatos/<LOGÍSTICA CUMBRES application>`, whose template has no CSF row
  (the document belongs to the HEB template). It shows a hired person's document with no vacante or status, and gives
  no way to remind the candidate.
- **Proposal:**
  - Link to the application whose template includes the type, or to a person-level document view.
  - Add the vacante and stage to the row.
  - Add «Avisar al candidato».
  - Leave out documents of closed applications, or group them.

#### A-9 · Med · The candidate app shows one checklist when the person has two applications
- **Route:** candidate «Mis documentos».
- **Evidence:** after Laura added Sofía to LOGÍSTICA CUMBRES, «Mis documentos» showed only that vacante's standard
  template (11 rows, «4 de 6»), with no vacante name. «Mi postulación» shows both applications.
- **Proposal:** title the checklist with its vacante, and show one section per open application, or the union with a
  «para HEB / para LOGÍSTICA CUMBRES» tag per row.

#### A-10 · Med · Administradores are blind to recruiting activity, even when covering
- **Route:** bell (owner, Carla); «Ver como reclutador».
- **Evidence:**
  - The owner and Carla got no bell for the client comment, the uploads or the hire.
  - In «Ver como reclutador» (Mónica) the bell read «Sin avisos.» while Mónica had 9 unread upload lines and a client
    comment.
  - The apoyo recruiter gets no upload bells (§5, Pass 2 verification).
- **Proposal:**
  - In cover mode, show the covered recruiter's bell (read-only, or marked as read by the coverer).
  - Send upload bells to líder and apoyo.
  - Give Administradores an opt-in daily digest of client comments without a reply.

#### A-11 · Med · Portal visibility is on by default and shown nowhere
- **Route:** «Nueva vacante» (last field), vacante header, client «Vacantes» tab.
- **Evidence:**
  - «Visible en el portal del cliente» starts on, and the new vacante appeared in Gabriela's portal at once.
  - The vacante header and the client's Vacantes tab do not show it; «HEB – Cajero» is hidden and nothing says so.
- **Proposal:**
  - Show a «Visible para el cliente / Oculta» chip in the vacante header, the vacantes table and the client tab.
  - Decide the default with the owner (§6): «on» is a disclosure the admin may not notice.

#### A-12 · Low · The hire dialog defaults the start date to today
- **Route:** «Contratar a …» → Fecha de ingreso.
- **Evidence:** the date input came prefilled with today (19/12/2026), and the hire was saved with start = hire day.
  The portal then showed «Fecha de ingreso: 19/12/2026». (Pass 3 correction: pass 2 said a typed date «did not
  replace» the default; pass 1 and pass 3 typed other dates without trouble, so that was an input quirk of the test
  tool. The finding stands: the default lets a hurried user keep today without choosing it.)
- **Proposal:** leave the date empty and required, or default it to the next business day. Show it in words in the
  confirmation («martes 5 de enero»). The text «Faltan 1 documento» should read «Falta 1 documento».

#### A-13 · Low · Payroll-only document types are offered for candidate templates
- **Route:** «Plantillas de documentos» (owner).
- **Evidence:** «Estado de cuenta o carátula CLABE» is selectable in a «Candidatos» template; D102 removed bank data
  from candidates. «Contrato firmado» is shown to Carla too.
- **Proposal:** mark document types by scope (candidatos / empleados / ambos), and list in a template only the types of
  its scope.

#### A-14 · Low · Small copy issues in the setup path
- **Route:** capture toast, hire dialog, reports.
- **Evidence:**
  - «Sofía Garza Leal agregado a …»;
  - «Faltan 1 documento obligatorio»;
  - «Fill rate», «Headcount solicitado»;
  - «2.5» without «días» in «Fuentes»;
  - «Rango anterior: 13/01/2025 – 31/12/2025»;
  - «Vacantes abiertas» in Inicio against «Abiertas / En proceso» in Resumen;
  - «Sueldo ofrecido» not prefilled from the vacante.
- **Proposal:** neutral «Se agregó a Sofía Garza Leal a …»; singular agreement; «Cobertura» and «Plazas solicitadas»;
  units everywhere; «mismo periodo del año anterior»; one definition of «abierta»; prefill the salary.

#### A-15 · Low · Phone validation is opaque
- **Route:** «Invitar usuario» and contacts → Celular.
- **Evidence:** «81-1555-0199» gave «Revisa este campo.», and the hint «10 dígitos» vanished.
- **Proposal:** strip spaces and dashes before validating, or say «Escribe 10 dígitos, sin espacios ni guiones».

#### A-16 · Med · «Presentados» means «capturados»
- **Route:** Reclutadores cards and detail; reports «Rendimiento» and «Vacantes por cliente».
- **Evidence:**
  - Mónica: «3 Presentados · 3 Contratados · 100 %», with 3 candidates captured in all.
  - In agency language «presentado» is a submittal to the client (Apto).
  - The API already returns `CandidatesSuitable`; the cards do not show it.
- **Proposal:** rename to «Capturados», add «Presentados (Apto)», and compute conversion as contratados / presentados.
  Add «tiempo a presentar» (research KPI 13).

#### A-17 · Med · Deactivating a client changes almost nothing and warns about nothing
- **Route:** «Editar cliente» → Activo.
- **Evidence:** HEB went «Inactivo» with only «Cliente actualizado». Its 2 open vacantes stayed *En proceso*, and both
  portal contacts kept full access.
- **Proposal:**
  - Confirm with the consequences («2 vacantes abiertas, 2 usuarios del portal»).
  - Offer to pause or cancel the vacantes and to suspend portal access, or block deactivation while vacantes are open.

#### A-18 · Low · Actions are offered that the API then refuses
- **Route:** Clientes → Contactos → «Invitar al portal» (as Carla).
- **Evidence:** Carla, without «Usuarios», sees the button and a confirmation, then «No tienes permiso de «Usuarios».
  Pídelo al administrador.».
- **Proposal:** hide «Invitar al portal» without the `users` grant, or show «Pide a un administrador con Usuarios que lo
  invite».

**What works well (pass 2):**
- the email-link sign-in for clients and candidates;
- the portal's initials-until-Apto rule and its scoping by URL;
- the mobile layout of the portal;
- file validation (type by content, 10 MB) with clear Spanish messages;
- the «¿Descartar los cambios?» guard;
- the assignment panel with workload;
- «Ver como reclutador» with its audit banner;
- D108 on Catálogos for Carla;
- the six reports, with a shared filter bar and working Excel and PDF exports.

---

## 8. Pass 3 — Unexplored paths and edge cases

**Date and environment:** 2026-12-19, guided-demo stack, starting from snapshot **fin**. At the end the demo was
restored to snapshot **A** (`npm run demo:restore -- A`), ready to present from the start; none of the pass 3 data
remains.

**Accounts:** `edgar@demo.test` (owner), `laura.trevino@demo.test` and `monica.soto@demo.test` (recruiters),
`gabriela.villarreal@demo.test` (HEB portal). Fictitious people created for this pass:
- **Valeria Ríos Cantú** (`valeria.rios@demo.test`), captured by the owner in «HEB – Cajero»;
- **Diana Leal Ochoa** (`diana.leal@demo.test`), captured by Mónica in «HEB – Cajero» and reused by Laura in
  «LOGÍSTICA CUMBRES – Ayudante general»: one person, two open applications, two clients, two recruiters;
- **María Guadalupe del Socorro de los Ángeles Santibañez Villarreal Garza-Montemayor**, a long-name capture;
- **Maximiliano Alejandro de la Garza Villarreal Montemayor**, a new recruiter with nothing assigned.

**Setup on «HEB – Cajero»:** Mónica líder, Laura apoyo, «Visible en el portal del cliente» on.

**Viewports:** 1211 × 908 by default; 1280 × 800 for the admin Kanban; 390 × 844 for the candidate app. Setup steps
that were not themselves under test (assignments, some stage moves) went through the API as the same users. Every
behaviour reported below was seen on screen, or read back from the API as the same user.

### 8.1 Paths tried

| # | Path | What happened | Verdict |
|---|---|---|---|
| 1 | Vacante **paused** with Valeria in Apto (interview 22/12) and Carlos in Nuevo | Dialog «¿Pausar la vacante? No se podrán mover candidatos hasta reabrirla. · Motivo*». The header reads «Pausada» and «Nuevo candidato» disappears. The **client** sees «Pausada» with no reason. The **candidate** still reads «Te seleccionamos para presentarte con la empresa. Te contactaremos…» and «Entrevista: 22/12/2026 11:00». **No bell** reaches Mónica or Laura, and no email goes out. | Issue (E-4) |
| 2 | The same vacante **cancelled** | The dialog says only «La vacante deja de recibir candidatos. Puedes reabrirla después.», with buttons «Cancelar» / «Cancelar vacante». It does not mention the 2 candidates or the pending interview. Both candidates stay in Nuevo and Apto, and the interview stays «Pendiente». The candidate app switches to «Este proceso ya concluyó. Gracias por tu interés.», with no email. The client card reads «Cancelada» and keeps its counters. | Issue (E-4) |
| 3 | The same vacante **reopened** | «Reabrir» acts at once: no confirmation, no reason, toast «Vacante en proceso». The candidate's «concluyó» silently turns back into «Te seleccionamos» with the old interview. The «Actividad» tab logs all three changes with their reasons. Good. | Issue (E-4) |
| 4 | «**Duplicar vacante**» on HEB – Cajero, and on LOGÍSTICA CUMBRES through the API | One click, no form, toast «Vacante duplicada». The copy is «Abierta» with the same headcount and salary, and the **same portal visibility** (LOGÍSTICA's copy was public at once). The **líder and the apoyo are dropped**. The original and the copy are both named «HEB – Cajero · 19/12/2026», because both were requested the same day. | Issue (E-5) |
| 5 | Headcount 1, Valeria hired (*Cubierta*), then raised to 2 | «Editar» → «Vacantes solicitadas 2» → «Vacante actualizada». It goes back to *En proceso*, `filledAt` is cleared, and «Actividad» logs «Cubierta → En proceso». A double click on «Guardar» saved once. Recruiters are not told that a plaza reopened. | OK |
| 6 | One person, **two open applications** (Diana: HEB with Mónica, LOGÍSTICA with Laura) | «Mi postulación» shows two cards, each with its own «Te acompaña». «Mis documentos» shows one checklist with no vacante name (A-9). One INE upload sent a bell to **both** owners. Both recruiters scheduled an interview for **22/12 10:00**, one at «HEB Monterrey Centro» and one at «Bodega Escobedo». Both were accepted and both were emailed, with no warning to anyone. Each client sees only its own application. | Issue (E-6, E-7) |
| 7 | **Two recruiters** on the same shared document | Mónica validated Diana's INE. A minute later Laura, from a stale page, rejected it («La foto está borrosa»). The rejection won with no conflict. Mónica was not told, and Diana got «Revisa tu documento». | Issue (E-7) |
| 8 | **Two tabs** on the same person (the recruiter's «Datos personales» panel open; the candidate saves «Mi perfil») | Diana saved NSS «12345678901» and «Calle: Av. Sendero» → «Tus datos se guardaron». Laura's panel, opened earlier, then saved an RFC → «Datos actualizados». **NSS and street are now empty** in the database. | Issue (E-2) |
| 9 | Moving **backwards**, Apto → Nuevo | Stage menu → «Mover a Nuevo», toast «Diana Leal Ochoa → Nuevo». No confirmation and no reason. The candidate's card goes from «Te seleccionamos…» back to «Recibimos tu postulación», and the interview is still shown. | Issue (E-9) |
| 10 | **No apto, then back to Apto** | No apto asks «Motivo*» («No cumple horario»). Apto then needs no reason; the reason is cleared, and «Historial» keeps both moves. The interview stayed «Pendiente» throughout the No apto. | Issue (E-9) |
| 11 | Interview marked «**No se presentó**» | Saved for an interview dated 22/12 while today is 19/12. Diana stays Apto. The Kanban card shows nothing, no next step is offered, and the client portal still lists the interview date. | Issue (confirms R-6, R-7) |
| 12 | Laura opens, by URL, a candidate and a vacante that are not hers | «El candidato no existe o no pertenece a tus vacantes.» / «La vacante no existe o no está asignada a ti.»; another person's documents give 404 «La persona no existe.». | OK |
| 13 | The client opens another client's vacante by URL, and a malformed id | «La vacante no existe o no está disponible en el portal.» A malformed id shows «No se pudo completar la operación. Inténtalo de nuevo.», which invites a pointless retry. | OK (Low copy, E-17) |
| 14 | The candidate opens `/postulacion` after **every application closed** (Diana discarded in both) | Both cards read «Este proceso ya concluyó. Gracias por tu interés.», with no email and no reason. «Mis documentos» still asks for «0 de 6 obligatorios» with upload buttons. | Issue (E-12) |
| 15 | **Privacy notice declined** | «Continuar» stays disabled until the box is ticked. «Salir» signs out with no word of explanation. Valeria had already been Apto, with her full name in the portal, before she ever saw the notice (R-27). The notice has no version or date, says «la empresa de la vacante» while Diana has two companies, and routes ARCO requests only to «quien te acompaña». | Issue (E-11) |
| 16 | **Used or invalid sign-in link** | It first asks for the email again (in a new session), then says «El enlace ya se usó o caducó. Pide uno nuevo.» with «Enviar enlace». Clear. | OK |
| 17 | **Deactivating a recruiter who leads vacantes** (Laura: 2 as líder, 1 as apoyo) | The «Activo» toggle on her Reclutadores page acts in one click, with toast «Laura Treviño: inactivo» and no confirmation. She stays líder of 2 open vacantes. «Asignar vacante» and «Ver como reclutador» become disabled, so nobody can cover her. Diana's app still says «Te acompaña Laura Treviño» with her email. **Her phone was erased**: it stays empty after reactivating, and the candidate's «call» line and the portal phone disappear. | Issue (E-1, E-3) |
| 18 | «**Ver como reclutador**» for a recruiter with nothing (Maximiliano) | «No tienes vacantes asignadas.» speaks to the covering admin as «tú». «Mis candidatos» says «Sin candidatos con estos filtros.» with no filter set. «Nuevo candidato» opens a form that cannot be saved («No hay vacantes abiertas o en proceso.»). | Issue (E-13) |
| 19 | **Notes editor** with long text and links | 466 characters wrap well. A double click on «Guardar nota» saved one note. A pasted URL stays plain text. «Agregar hipervínculo» silently drops `javascript:…` (safe) and also a URL without `https://`. | Issue, Low (E-16) |
| 20 | **Search** with accents, word order, a CURP and a phone | «Buscar persona ya capturada» (registry): «perez» → nothing, «Pérez» → Juan; «Juan Pérez» → nothing; «PEGJ950312» → nothing, while the full CURP works; «811-000-0101» → nothing. «Mis candidatos»: «perez» works (accent-insensitive), but «carlos rangel» and «811 999 0088» find nothing, and a CURP cannot be searched. «Vacantes» has no search box. | Issue (E-8) |
| 21 | **Sorting and paging** in the lists | Headers sort with Spanish collation; pages of 15/25/50 (`libs/ui/src/pager.ts`). The sort is lost when returning from a profile. | OK (Low, E-17) |
| 22 | **390 px** on every candidate screen | No horizontal scroll. The stepper labels collide («EntrevistaSeleccionado»). In «Mi perfil» the hint under «Correo» runs into the «Celular» label. The app does not refresh by itself: a stale «concluyó» stayed until a reload. | Issue, Low (E-14) |
| 23 | **1280 px**: admin Kanban and profile | 4 full columns plus part of «No apto». «Contratado» and «Descartado» are off-screen (R-15 confirmed). On the profile the tabs need arrows to reach «Historial». «Mis candidatos» shows only Nombre, Teléfono and Vacante at 1211 px. Reports were not re-run (pass 2 covered them at 1024 px). | Issue (R-15) |
| 24 | **Keyboard-only** Kanban | Cards are focusable (`tabindex="0"`), and Enter opens the profile (`kanban.ts`). There is no keyboard way to move a card, and columns and cards have no accessible name. A move is only possible through the profile's stage menu. | Issue, Low (E-15) |
| 25 | **Browser back/forward** with a side panel open | Back closes the panel by leaving the page. With unsaved text in «Editar vacante» (Horario), Back **discarded it silently**, while Escape asks «¿Descartar los cambios?». | Issue (E-10) |
| 26 | **Double-clicking save** buttons | «Guardar» on «Nuevo candidato», «Editar vacante» and «Guardar nota»: one record each, no duplicates. | OK |
| 27 | **Very long names** | The long candidate name wraps well on the Kanban card and in the toast («… agregado a …», A-14). The long recruiter name takes 4 lines in the recruiter header and pushes the buttons. The assignment panel reads «1 vacantes». | OK (Low, E-17) |
| 28 | **Empty states** for a fresh recruiter | See #18. Reclutadores shows the new recruiter's card with zeros and no «Invitación pendiente». | Issue, Low (E-13) |

**Emails during the run** (subjects only, from `demo/.state/api.log`): «Tu postulación» ×3, «Tu entrevista» ×3, «Revisa
tu documento» ×1, «¡Felicidades! La empresa te contrató» ×1, «Tu acceso a Workforce Solutions» ×1. **None** for the
pause, the cancellation, the reopening, the backwards move, the No apto, the no-show or the two Descartados. Two
subjects carried the internal suffix: «Tu entrevista: HEB – Cajero · 19/12/2026».

### 8.2 Findings (pass 3)

Severity as in §1.

#### E-1 · High · The «Activo» toggle on a recruiter erases her phone
- **Route:** `/reclutadores/:id`, the «Activo» toggle; `apps/admin/src/app/recruiters/recruiter-detail.ts` `setActive()`.
- **Evidence:**
  - Laura's phone 8115550177 was `null` after one off/on cycle (`GET /v1/recruiters`).
  - `setActive()` sends `UpdateUserRequest` without `phone`, and `UserEndpoints.cs` sets `user.Phone =
    r.Phone.Clean()` for every staff user.
  - The effect reaches outside: the candidate's «Te acompaña» lost its «call» line, and the portal's «Responsable»
    lost the phone that D104 promises.
  - The Usuarios panel sends the phone, so only this toggle is affected.
- **Proposal:** send the current phone, or better, a dedicated `POST /users/{id}/active` that touches only
  `IsActive`. Add a regression test.

#### E-2 · High · A stale form silently overwrites newer personal data
- **Route:** `/mis-candidatos/:id` → «Datos personales · Editar»; candidate «Mi perfil».
- **Evidence:**
  - Diana saved NSS and street in «Mi perfil».
  - Laura's panel, opened before that, saved an RFC.
  - NSS and street went back to empty. Neither side was warned.
  - The same full-record PUT is used for vacantes and users, so any two editors can do this.
- **Proposal:**
  - Optimistic concurrency: a row version sent with the form. On a mismatch, answer 409 «Alguien más cambió estos
    datos. Recarga para ver la versión actual.».
  - At least, send only the fields that changed.

#### E-3 · High · Deactivating a recruiter strands her vacantes and her candidates
- **Route:** `/reclutadores/:id` «Activo»; Usuarios «Desactivar usuario».
- **Evidence:**
  - One click, no confirmation.
  - Laura stayed líder of 2 open vacantes and apoyo of 1.
  - Her candidates still read «Te acompaña Laura Treviño», with an email nobody will read.
  - Upload bells keep going to her.
  - «Asignar vacante» and «Ver como reclutador» become disabled, so an Administrador cannot even cover her.
- **Proposal:**
  - A confirmation that lists her vacantes and candidates, and asks for a new líder per vacante, or one person for
    all.
  - Move the candidates' `recruiter_id` to that person, so the portals and the bells follow.
  - Keep cover mode available for inactive recruiters, read-only.

#### E-4 · High · Pausing, cancelling and reopening a vacante misinform the people in it
- **Route:** vacante «Más → Pausar / Cancelar vacante / Reabrir»; candidate «Mi postulación»; portal.
- **Evidence:**
  - **Paused:** the candidate is told «Te seleccionamos… Te contactaremos» and sees an interview on a frozen
    vacante.
  - **Cancelled:** «Este proceso ya concluyó» with no email. The applications stay open in their stages, and the
    pending interview stays pending.
  - **Reopened:** everything flips back silently. The candidate's process «concluded» and then un-concluded.
  - The recruiters (líder and apoyo) get no bell for any of the three.
  - The client sees «Pausada» / «Cancelada» with no reason.
- **Proposal:**
  - **Pausar:** the candidate sees «Este proceso está en pausa; te avisaremos», and pending interviews are flagged for
    the recruiter to cancel or keep.
  - **Cancelar:** the dialog lists the open candidates and interviews and offers «Cerrar a todos como Descartado ·
    Vacante cancelada». That close sends the candidate one short email (owner decision, D107).
  - **Reabrir:** a confirmation with «¿Reactivar a los candidatos que estaban en proceso?».
  - Bell the líder and apoyo on every status change.
  - Show the client a short reason chosen from a list.

#### E-5 · Med · «Duplicar vacante» publishes a copy with no team and a confusing name
- **Route:** vacante «Más → Duplicar vacante»; `POST /v1/openings/{id}/duplicate`.
- **Evidence:**
  - The copy is created at once, without a form. It keeps «Visible en el portal», so LOGÍSTICA's copy was public
    immediately, but it has no líder or apoyo, so the portal's «Responsable» is empty.
  - Both vacantes are named «HEB – Cajero · 19/12/2026», since the SPEC suffix is the request date and both share
    it.
  - The suffix comes and goes as the other vacante opens or closes: «HEB – Cajero» when paused, «· 19/12/2026» when
    reopened.
  - The suffix leaks into candidate emails («Tu entrevista: HEB – Cajero · 19/12/2026»), the candidate app and the
    portal, where the client never sees the other vacante.
- **Proposal:**
  - «Duplicar» opens «Nueva vacante» prefilled, hidden from the portal by default, with the original's líder and
    apoyo preselected.
  - Disambiguate with a stable, staff-only marker (site or «#2»), and never show it to candidates or clients.

#### E-6 · Med · Overlapping interviews of one person are not detected
- **Route:** «Programar entrevista»; candidate «Mi postulación».
- **Evidence:** Diana got two «Tu entrevista» emails for 22/12 10:00, in Monterrey Centro and in Escobedo. Neither
  recruiter saw the other's interview.
- **Proposal:**
  - Warn on save: «Diana tiene otra entrevista a esa hora: HEB – Cajero, con Mónica Soto».
  - List the person's interviews in «Otras postulaciones» (R-2).

#### E-7 · Med · Shared documents have no owner of the decision
- **Route:** Documentos tab, Validar / Rechazar; bell.
- **Evidence:**
  - Both owners of Diana's applications got the upload bell.
  - Mónica's «Validado» was overturned by Laura's stale «Rechazar» a minute later. Last write wins, nobody is told,
    and the candidate received a rejection.
- **Proposal:**
  - Refuse a decision on a document that changed since the page loaded (409 «Mónica Soto ya lo validó a las 16:54»).
  - Show «validado por … · fecha» on the row.
  - Bell the previous reviewer when her decision is overturned.

#### E-8 · Med · Search misses accents, display order, partial CURP and formatted phones
- **Route:** «Nuevo candidato → Buscar persona ya capturada» (`GET /v1/people?search=`); «Mis candidatos»; «Vacantes».
- **Evidence:**
  - **Registry:** «perez» finds nothing while «Pérez» works; «Juan Pérez», the order D111 uses on every screen,
    finds nothing; a partial CURP and «811-000-0101» find nothing.
  - **List:** accent-insensitive, but «carlos rangel» and «811 999 0088» find nothing, and CURP is not searched.
  - **Vacantes:** no search box at all.
  - A recruiter who types «perez» concludes the person is new and creates a duplicate: R-17's warning would then
    matter even more.
- **Proposal:**
  - One normaliser on the server and the client: no accents or case, any word order, digits only for phones, CURP
    and RFC prefixes.
  - Add a search box to «Vacantes» and «Mis vacantes».

#### E-9 · Med · Backwards moves and reversed decisions need no reason and leave loose ends
- **Route:** stage menu and Kanban.
- **Evidence:**
  - Apto → Nuevo and No apto → Apto need no confirmation or reason, unlike the moves into No apto and Descartado, or
    out of Contratado (D109).
  - The candidate's app regresses from «Te seleccionamos» to «Recibimos tu postulación», with no explanation.
  - The client may already have seen the name (R-1).
  - The pending interview survives a No apto.
- **Proposal:**
  - Ask «Motivo» for any move out of Apto, No apto or Descartado. When leaving Apto, say «El cliente ya vio su
    nombre».
  - Close or flag pending interviews on No apto and Descartado (R-6).

#### E-10 · Med · Browser Back throws away a half-filled panel
- **Route:** every side panel (`openSidePanel`), e.g. «Editar vacante».
- **Evidence:** after typing a «Horario», Back left the page with no «¿Descartar los cambios?», which Escape does ask.
- **Proposal:**
  - Push a history entry when a panel opens, so Back closes the panel.
  - Run the same dirty-check guard on navigation.

#### E-11 · Med · Declining the privacy notice ends in silence, and the notice is thin
- **Route:** candidate `/aviso`.
- **Evidence:**
  - «Salir» signs out with no message, and the recruiter never learns of it.
  - The candidate could already be Apto with her name shown to the client (R-27).
  - The notice has no version or date, names a single «empresa de la vacante» for a person in two processes, and
    gives no ARCO contact apart from «quien te acompaña». LFPDPPP 2025 practice is a versioned notice, a separate
    consent to transfer data to the client, and a published ARCO channel.
- **Proposal:**
  - On «Salir»: «Sin tu aceptación no podemos continuar tu proceso. Si cambias de opinión, vuelve a entrar con tu
    enlace.».
  - Show «Aviso: no aceptado / aceptado el …» on the profile (R-27).
  - Version the notice, and add the agency's ARCO email and the transfer consent (owner decision, §6 Q1).

#### E-12 · Med · A closed process ends in silence for the candidate
- **Route:** candidate «Mi postulación» and «Mis documentos»; emails.
- **Evidence:**
  - Descartado, No apto and a cancelled vacante send nothing (D107 writes only on rejection, interview and hire).
  - The app says «Este proceso ya concluyó. Gracias por tu interés.» only if the candidate happens to sign in.
  - «Mis documentos» keeps asking for 6 mandatory documents after every process closed.
- **Proposal:**
  - A short, neutral closing email, never with the internal reason. Owner decision: D107 extension.
  - With no open application, hide the upload buttons and say «No necesitas subir documentos por ahora».
  - Offer «¿Quieres que te consideremos para otras vacantes?», an explicit talent-pool consent.

#### E-13 · Low · A recruiter with nothing assigned meets dead ends
- **Route:** `/mis-vacantes`, `/mis-candidatos` (also in cover mode).
- **Evidence:**
  - «No tienes vacantes asignadas.» is addressed to the covering admin.
  - «Sin candidatos con estos filtros.» appears with no filter set.
  - «Nuevo candidato» opens a form that cannot be saved.
- **Proposal:**
  - «Aún no tienes vacantes. Un administrador te las asigna; te llegará un aviso.» (or «Maximiliano no tiene…» in
    cover mode).
  - Disable «Nuevo candidato» with that hint.

#### E-14 · Low · Candidate app polish at 390 px, and stale data
- **Route:** candidate «Mi postulación», «Mi perfil».
- **Evidence:**
  - The stepper labels collide («EntrevistaSeleccionado»).
  - The «Correo» hint overlaps the «Celular» label.
  - Changes made by staff show only after a reload or the refresh icon.
- **Proposal:**
  - Shorter labels or icons only at < 400 px, and a two-line hint.
  - Refetch when the app regains focus.

#### E-15 · Low · The Kanban is mouse-only
- **Route:** `apps/admin/src/app/openings/kanban.ts`.
- **Evidence:** focusable cards with Enter → profile, but no keyboard move, and no accessible names on columns or
  cards.
- **Proposal:**
  - A «Mover a…» menu on each card (it also avoids R-1's accidental drops at the right edge).
  - `aria-label` on columns («Contactado, 1 candidato») and on cards.

#### E-16 · Low · Links in notes are hard to make
- **Route:** profile «Notas».
- **Evidence:** a pasted URL is not linked. A URL typed without `https://` is silently dropped, and so is a
  `javascript:` one (correctly, but with no message).
- **Proposal:**
  - Autolink pasted URLs.
  - Prefix `https://` when the scheme is missing.
  - Say «Ese enlace no es válido» when it is refused.

#### E-17 · Low · Small list and copy issues
- **Evidence:**
  - The sort is lost when coming back from a profile.
  - «1 vacantes» in «Asignar reclutador».
  - A long recruiter name takes four lines and pushes the header buttons.
  - A malformed portal URL says «Inténtalo de nuevo».
  - Raising the headcount of a *Cubierta* vacante notifies nobody.
- **Proposal:**
  - Keep the sort in the URL.
  - Singular / plural copy.
  - Truncate the name with a tooltip.
  - «La vacante no existe» for any bad id.
  - Bell the líder: «Se abrió una plaza más en …».

**Confirmations of earlier findings in pass 3:**
- **R-2:** Diana's two recruiters never saw each other's process.
- **R-6, R-7:** a no-show was accepted for a future date, with no next step.
- **R-12:** Valeria, captured by the owner outside cover mode, had no recruiter. Her hire counts for nobody: Mónica's
  card shows 2 contratados, not 3.
- **R-15:** Contratado and Descartado are off-screen at 1280 px.
- **R-27:** Valeria was Apto before she ever saw the notice.
- **A-9:** one checklist for two applications.
- **A-14:** «… agregado a …» for a woman.

**What works well (pass 3):**
- the recruiter and client scoping by URL;
- duplicate-safe save buttons;
- the «Actividad» log of status changes with reasons;
- headcount changes that recompute the status;
- the clear message for an expired or used link;
- sanitising of note links;
- Spanish-collation sorting and paging in every table.

---

## 9. Consolidated backlog

The 70 findings of the three passes (R-1…R-27, C-1…C-8, A-1…A-18, E-1…E-17), folded into **39 items**. Duplicates
and findings with a single fix share a row.

**Priorities:**
- **P0:** wrong data, or a broken promise to the client or the candidate;
- **P1:** recruiter efficiency and trust;
- **P2:** polish.

**Effort:** S ≤ 2 days, M ≤ 1 week, L > 1 week.

**Columns:**
- **Benefits:** Rec = recruiter, Cli = client, Cand = candidate, Adm = Administrador.
- **Decision:** «Yes» needs the owner first, with the §6 question or the D row it touches.

### P0 — wrong data or a broken promise (10)

| # | IDs | Problem | Proposal | Benefits | Effort | Decision |
|---|---|---|---|---|---|---|
| 1 | E-1 | The «Activo» toggle on a recruiter erases her phone; portals lose the D104 contact | Send the phone, or a dedicated «active» endpoint that touches only `IsActive`; regression test | Cand, Cli, Rec | S | No · **Done (commit d6da0da, 2026-12-19): a missing phone keeps the stored one; regression in `StaffPhoneTests`** |
| 2 | E-2 | A stale edit form wipes newer personal data (the candidate's NSS and address) | Row version with 409 «Alguien más cambió estos datos»; send only changed fields | Cand, Rec | M | No · **Done (D121) for the person record (Datos personales, Personal's panel, Mi perfil); open: «send only changed fields», and vacantes, clients, employees, users and catalogs still follow D93 (last save wins). Candidate-application fields have no edit panel, so nothing to guard there yet** |
| 3 | E-3 | Deactivating a recruiter leaves her as líder, as the candidates' contact and as the bell recipient, and blocks cover mode | Confirmation that lists her work and reassigns líder and candidates; cover mode stays available | Cand, Cli, Adm | M | Yes: §6 Q14 · **Done (D122): one replacement for all of her work, chosen each time (the only apoyo preselected); cover mode read-only. Open: a different líder per vacante, and her bell items already sent stay hers** |
| 4 | E-4 | Pause, cancel and reopen tell the candidate the wrong thing («Te seleccionamos» on a paused vacante; «concluyó» then undone); open candidates and interviews are left as they were; recruiters get no bell | Status-specific candidate copy; on cancel, close candidates and interviews in one step; reopen with confirmation; bells to líder and apoyo; reason shown to the client | Cand, Cli, Rec | M | Yes: §6 Q13, D107 · **Done (D118): on cancel the interviews are cancelled but the stages kept (so a reopen restores them); open: a reason catalog for the client and a notice to candidates when a paused vacante resumes** |
| 5 | R-1, R-27, E-11 | «Apto» reveals the name to the client in one drag, even before the candidate has seen the aviso; declining the aviso ends in silence; the aviso is unversioned, with no transfer consent and no ARCO channel | «Presentar al cliente» confirmation with an optional summary; aviso status on the profile and a warning when pending; versioned aviso with a separate consent to share with the client, and an ARCO email; explain «Salir» | Cand, Cli, Rec | M | Yes: §6 Q1, legal review · **Done (D128, D129, D130): versioned aviso per audience with a temporary text (legal review pending), transfer and bolsa de talento consents, the client sees initials until the transfer is authorized, chip and warning for staff, public page, aviso simplificado in the invitations. Open: the «Presentar al cliente» summary and the explanation of «Salir»** |
| 6 | A-3, C-3, R-19 | «Documentos N %» counts uploads nobody reviewed, and the client reads it as quality (75 % with a blank PDF) | Show «validados» to the client; two numbers in admin («4 entregados · 1 validado»); the hire warning lists «faltan» and «sin revisar»; preview beside Validar / Rechazar | Cli, Rec | M | No · **Done (D114), except the preview; Nómina → Personal back to delivered or validated (D123)** |
| 7 | A-1, A-2 | Expiry dates are never captured; fixed validity counts from the upload date, so nothing ever expires | Ask «Vigente hasta» or «Fecha de emisión» at upload or at «Validar»; show «Vencido»; an expired document counts as missing | Cli, Adm | M | No · **Done (D115)** |
| 8 | R-5, E-6 | A reschedule leaves the candidate with the old time in her only email; overlapping interviews of one person go unnoticed | Email on reschedule and cancel; reminder the day before; «Confirmo asistencia / No puedo ir»; warning on a time clash across applications | Cand, Cli, Rec | M | Yes: D107 extension · **Done (D119, D120), except «Confirmo asistencia / No puedo ir» and the «No se presentó» metric** |
| 9 | A-6, E-7 | A validated document can be replaced silently by the candidate, or overturned by a second recruiter from a stale page | Confirm before replacing a validated file and keep it until the new one is reviewed; 409 on a stale decision; «validado por … · fecha» on the row; bell to the overturned reviewer | Rec, Cli | M | No · **Done (D116), except the bell to the overturned reviewer** |
| 10 | A-7 | A post-hire rejection reaches no one, after the candidate was promised «te avisaremos» | Email it (the hire's own template), or say «No se envió correo» to staff; drop «te avisaremos» on closed applications | Cand | S | Yes: D107 · **Done (D117)** |

### P1 — recruiter efficiency and trust (21)

| # | IDs | Problem | Proposal | Benefits | Effort | Decision |
|---|---|---|---|---|---|---|
| 11 | R-2, R-26, A-8, A-9 | A person's other applications are invisible: reuse after a hire, two recruiters blind to each other, one checklist for two processes, «Documentos por vencer» on the wrong application | «Otras postulaciones» card (vacante, stage, recruiter, interviews, notes link); on hire, offer to close the others and bell their recruiters; warn at capture; checklist per application; link expiring documents to the right one | Rec, Cand, Cli | M | Yes: §6 Q6 · **Done (D148, D151): «Otras postulaciones» card (no notes: owner), warning at capture, the hire offers to close the others and bells their recruiters, «Documentos por vencer» on the right application; one checklist per open application in the Candidates app (D151)** |
| 12 | R-3, R-23 | No «Mi día»; lists are not work queues | «Mi día»: today's interviews, uploads to review, unanswered comments, stuck candidates; default «Activas»; stage age and «Última actividad» | Rec | M | No · **Done (D142)** |
| 13 | R-4, R-18, A-10 | The bell opens the wrong tab on a stale page, is hard to scan, misses the apoyo, and is empty in cover mode | Deep links (`?tab=`) with a refetch; unread in bold, grouped, «volvió a subir»; upload bells to líder and apoyo; the covered recruiter's bell in cover mode; opt-in admin digest | Rec, Adm | M | No · **Done (D141)** |
| 14 | R-10, C-2, C-7 | The client is never told anything after the invitation | Daily client digest: presented, replies, hires; unread badges in the portal; «Enviado a Mónica Soto» toast | Cli | M | Yes: §6 Q2 · **Done (D146): daily `client-digest` with opt-out, «nuevos» badges per vacante, «Enviado a …» toasts on both sides. Open: «Respondido / Sin respuesta» chip** |
| 15 | R-11, C-1 | The portal is read-only when the client must decide; requests arrive as free text per vacante | Per-candidate «Me interesa · Agendar entrevista · No me interesa (motivo)» that bells the recruiter and feeds «Motivos de pérdida» | Cli, Rec | L | Yes: §6 Q3, SPEC §4.6 · **Done (D145): answer per candidate with motivos, bell, card chip and profile, «Respuestas del cliente» in Mi día, «No le interesó al cliente» in Motivos de pérdida; comments «Sobre» a candidate. Open: one-click interview from «Agendar entrevista»; the editable reason catalog came with D147** |
| 16 | R-6, R-7 | Interview and stage are separate chores; the form cannot record the client's interviewer or site; a no-show is accepted for a future date | A drop on Entrevista opens the form; a result proposes the next stage; interviewer defaults to «yo» and allows «Con el cliente»; «Lugar» from the client's sites; result only after the date; close interviews on exit stages | Rec, Cli | M | Partly: §6 Q4 · **Done (D140)** |
| 17 | R-8 | Reasons are free text (No apto, Descartado, document rejection) | Short catalogs plus «Otro» | Rec, Adm | S | Yes: §6 Q10 · **Done (D147): four catalogs in Catálogos (No apto, Descartado, rechazo de documento, «No me interesa» of the portal) from a proposed list, «Otro» with its text** |
| 18 | R-9, A-11 | Portal visibility is on by default and shown nowhere | «Visible para el cliente / Oculta» chip in the header, tables and client tab; decide the default | Rec, Adm, Cli | S | Yes: default · **Done (D144): default stays visible (owner); chip in the header with the portal users, the tables and the client's tab** |
| 19 | E-8, R-17 | Search misses accents, «Nombre Apellido» order, partial CURP and formatted phones; duplicates are warned by CURP/RFC only | One normaliser on server and client; search box on Vacantes; duplicate warning by phone and email with «Usar esa persona» | Rec | S | No · **Done (D131)** |
| 20 | E-9 | Backwards moves and reversed decisions need no reason; the candidate's app regresses silently | «Motivo» for moves out of Apto, No apto and Descartado; «El cliente ya vio su nombre» when leaving Apto | Rec, Cli, Cand | S | No · **Done (D132)** |
| 21 | E-5 | «Duplicar» publishes a copy with no team at once, and both vacantes get the same name, which leaks into emails and portals | «Duplicar» opens a prefilled «Nueva vacante», hidden by default, with the team preselected; staff-only disambiguator | Adm, Cli, Cand | S | No · **Done (D133)** |
| 22 | R-15, E-15 | The Kanban and tables do not fit 1280 px (accidental Apto drops); the Kanban is mouse-only | Narrower columns, a «Cerrados» drop zone, sticky first column; a «Mover a…» menu on each card; aria labels | Rec | M | No · **Done (D143)** |
| 23 | R-12, R-16, A-16 | Attribution and metrics are wrong: unowned candidates (Valeria's hire counts for nobody), «Presentados» means captured, «días de proceso» runs to the start date | Unowned candidates go to the líder; «Capturados» vs «Presentados (Apto)»; time-to-hire ends at Contratado; «en esta etapa N d» on cards | Adm, Rec | M | Yes: §6 Q7, Q12 · **Done (D149, D142): unowned applications go to the líder (and were backfilled), «Capturados» vs «Presentados (Apto)», conversion over presentados, time-to-hire ends at the move to Contratado with the start as a separate figure; stage age on cards in D142** |
| 24 | R-13, R-14, R-25 (email hint) | Side effects are invisible (emails, document decisions); «Reenviar invitación» when none was sent, shown on closed applications | Toasts end with «Le enviamos un correo a …»; «Historial» logs emails and document decisions; «Enviar / Reenviar» by state; hint under «Correo» | Rec | S | No · **Done (D134)** |
| 25 | R-20, R-21 | No way to nudge missing documents; phones are not actionable | «Recordar documentos pendientes» email; `tel:` and `wa.me` links next to every phone | Rec, Cand | S | No (wa.me is only a link; no templated WhatsApp, §6 Q15 answered: D127) · **Done (D134)** |
| 26 | R-22, C-5, A-12 | Nothing after the hire: no start confirmation or guarantee, leftover candidates, the client unaware of missing documents, start date defaulting to today | «Ingreso confirmado / No se presentó» after the date; optional guarantee per client; «Cerrar a los demás» on *Cubierta*; pending document names on the portal card; empty, required start date | Cli, Rec | L | Yes: §6 Q8, D105 · **Done (D150): «¿Se presentó?» (Mi día, bell) with «Ingreso confirmado» / «No se presentó» (the plaza reopens, the client hears it in the digest), «Cerrar a los demás» on Cubierta, missing document names on the portal card, empty required start date. Guarantee period not built (owner)** |
| 27 | E-12 | A closed process ends in silence and still asks for documents | Short closing email without the internal reason; hide uploads with no open application; talent-pool consent | Cand | S | Yes: §6 Q13, D107 · **Done (D151): closing email for No apto / Descartado without the reason, with the bolsa de talento (D128) or legal-retention wording; uploads hidden with no process open. Open: a notice when a paused vacante resumes** |
| 28 | A-17 | Deactivating a client leaves its portal users and open vacantes untouched, with no warning | Confirmation with the consequences; offer to pause the vacantes and suspend portal access | Adm, Cli | S | Yes · **Done (D152): confirmation with the consequences, optional pause of the open vacantes and deactivation of the portal users, audited** |
| 29 | E-10 | Browser Back discards a half-filled side panel | History entry per panel; the dirty-check guard on navigation | Rec, Adm | S | No · **Done (D137)** — built without a history entry per panel: Back is cancelled by the route guard (`sidePanelGuard`), which closes the panel with the same dirty-check and keeps the page |
| 30 | C-4 | The client cannot see the terms of her own job order | «Datos de la vacante» card with client-safe fields (never sexo / edad) | Cli | S | Yes: which fields · **Done (D144): puesto, vacantes solicitadas, turno / horario, zona, sueldo, prestaciones, escolaridad; never sexo / edad** |
| 31 | A-4 | «Marcada de entrada en una vacante nueva» does nothing | Preselect default benefits on create; test | Adm | S | No · **Done (D133)** |

### P2 — polish (8)

| # | IDs | Problem | Proposal | Benefits | Effort | Decision |
|---|---|---|---|---|---|---|
| 32 | A-5, A-13 | Duplicate document-type names accepted; payroll-only types offered in candidate templates | Refuse duplicates (case- and accent-insensitive); scope types to candidatos / empleados | Adm | S | No · **Done (D135)** |
| 33 | A-14, A-15, C-8, R-24, E-17 | Copy and small UI: «agregado» for women, «Faltan 1», «Fill rate», «1 vacantes», opaque phone validation, clipped portal menu, silent forbidden redirect, sort lost on back, long names in headers, «Inténtalo de nuevo» for a bad id | The fixes listed in each finding | All | S | No · **Done (D137)** |
| 34 | E-13 | Dead-end empty states for a recruiter with nothing | Next-step copy; disable «Nuevo candidato» with a hint | Rec, Adm | S | No · **Done (D139)** |
| 35 | E-14 | Candidate app at 390 px (stepper labels, overlapping hint); stale until reload | Compact stepper; refetch on focus | Cand | S | No · **Done (D139)** |
| 36 | E-16 | Links in notes are hard to make | Autolink, add `https://`, error message | Rec | S | No · **Done (D139)** |
| 37 | C-6 | No job order from the portal | Short request form that creates an «Abierta» vacante for the admin to complete | Cli, Adm | L | Yes · **Dropped by the owner (2026-12-20)** |
| 38 | A-18 | Actions shown that the API then refuses («Invitar al portal» for Carla) | Hide without the grant, or explain who can | Adm | S | No · **Done (D134)** |
| 39 | R-25 (rest) | Capture lacks «Referido por» and a salary prefilled from the vacante | Conditional «Referido por»; prefill «Sueldo ofrecido» | Rec | S | No · **Done (D134)** |

**Totals:** 70 findings → 39 items: **10 P0**, **21 P1**, **8 P2**. 17 items need an owner decision, mostly on candidate
and client emails (D107), the client portal (SPEC §4.6) and privacy (§6 Q1).

---

## 10. Proposed recruiter flow (to-be)

The same day as §2, once the P0 and P1 items are done. The numbers after the last «·» of each label are §9 items.
Green nodes are new or changed steps; dotted arrows are what the system now does for the recruiter.

```mermaid
flowchart TD
  classDef rec fill:#e3ecff,stroke:#3557b7,color:#0b1d4d
  classDef cand fill:#e6f6ea,stroke:#2e7d4f,color:#0d3b1f
  classDef cli fill:#fff4dc,stroke:#b7831b,color:#4a3205
  classDef adm fill:#efe6fa,stroke:#6a3fb0,color:#2a1250
  classDef sys fill:#f2f2f2,stroke:#888,color:#222
  classDef new fill:#dff5e3,stroke:#1e8a3c,color:#0b3d1a,stroke-width:2px

  A0["Admin: crea la vacante · ve si es visible para el cliente · 18"]:::adm
  A1["Admin: asigna líder y apoyo · al desactivar a alguien, reasigna su trabajo · 3"]:::adm
  N1["Campana: te asignaron la vacante"]:::sys
  A0 --> A1 -.-> N1 --> S0

  S0["«Mi día»: entrevistas de hoy y mañana, documentos por revisar, comentarios sin responder, candidatos estancados · 12"]:::new
  S0 --> C0["Nuevo candidato: búsqueda sin acentos, por celular o CURP parcial · 19"]:::new
  C0 -.-> W1["Aviso: esa persona ya existe · sus otras postulaciones y si ya fue contratada · 11, 19"]:::sys
  C0 --> K0["Tarjeta en Nuevo · toast: le enviamos su acceso por correo · 24"]:::rec
  K0 --> K1["Contactado: llamar o WhatsApp desde el perfil · 25"]:::new
  K1 --> I1["Mover a Entrevista abre Programar entrevista: entrevistador, sitio del cliente, aviso de choque de horario · 8, 16"]:::new
  I1 -.-> E2["Correo, recordatorio un día antes y botón Confirmo asistencia · 8"]:::cand
  I1 --> I3{"Resultado, solo después de la fecha · 16"}:::rec
  I3 -- "No se presentó" --> X1["Descartado con motivo de catálogo · cierra entrevistas · 17, 20"]:::new
  X1 -.-> E5["Correo breve de cierre al candidato · 27"]:::cand

  subgraph DOCS [Documentos en paralelo]
    D0["Candidato sube · una lista por postulación · 11"]:::cand
    D1["Campana a líder y apoyo · abre la pestaña Documentos ya actualizada · 13"]:::sys
    D2["Vista previa junto a Validar o Rechazar · vigencia capturada · validado por · 6, 7, 9"]:::new
    D3["Recordar documentos pendientes, un clic · 25"]:::new
    D0 -.-> D1 --> D2
    D2 -.-> D3
  end

  I3 -- "Asistió" --> PRE["Presentar al cliente: confirmación, resumen, aviso aceptado · 5"]:::new
  PRE -.-> V1["Portal y resumen por correo al cliente: candidato presentado, documentos validados · 6, 14"]:::cli
  V1 --> CL["Cliente: Me interesa, Agendar entrevista o No me interesa con motivo · 15"]:::cli
  CL -.-> N3["Campana en ese candidato · aparece en Mi día · 13, 15"]:::sys
  N3 --> R1["Reclutadora agenda o responde · el cliente recibe aviso · 14, 16"]:::rec
  R1 --> H1["Contratar: fecha de ingreso elegida, sueldo confirmado, faltantes y sin revisar · 6, 26"]:::new
  H1 -.-> H2["Sus otras postulaciones: cerrar o avisar a su reclutadora · 11"]:::sys
  H1 -.-> E4["Correo al candidato y aviso al cliente con la fecha de ingreso · 14"]:::cand
  H1 --> G1["Tras la fecha: ingreso confirmado o no se presentó · periodo de garantía si el cliente lo tiene · 26"]:::new
  G1 --> FIN["Fin, D101: la persona es empleada del cliente"]:::rec
  G1 -.-> CUB["Vacante Cubierta: cerrar a los demás candidatos con un clic · 26"]:::sys
```

**What changes for the recruiter:**
- **The day starts from a list, not from memory.** «Mi día» gathers what pass 1 found scattered across the bell, two
  tables and her head (item 12).
- **Every step leads to the next.** Moving to Entrevista opens the scheduling form; a result proposes the next stage;
  a hire offers to close the person's other processes and the vacante's leftover candidates (items 11, 16, 26).
- **Presenting to the client is a deliberate act.** It has a confirmation, a summary and the candidate's consent;
  the client is notified and answers per candidate, so requests no longer arrive as free text to re-key (items 5, 14,
  15).
- **The system does the reminding.** Interview reminders and confirmations, document nudges and closing emails replace
  the WhatsApp chasing pass 1 found outside the app (items 8, 25, 27).
- **She can trust what she sees.** Validated means validated, a stale page cannot overwrite newer data or another
  recruiter's decision, and status changes reach everyone involved (items 2, 4, 6, 9).

---

## 11. Benefits for the candidate and the client

### 11.1 The candidate

| Today | With the backlog |
|---|---|
| Signs in by email link with no password; a short aviso; the stage in plain words; the next interview with time and place (D106); the recruiter's name, phone and email (D104); a document checklist with reasons for rejections; mobile-first upload with camera | **Correct information:** never «Te seleccionamos» on a paused vacante, never a stale interview time (items 4, 8) |
| Four emails: postulación, entrevista, documento rechazado, contratación | **Fewer wasted trips:** reminder the day before, «Confirmo asistencia / No puedo ir», and no double booking across two processes (item 8) |
| A paused, cancelled or reopened vacante changes her screen without a word; a reschedule is silent; a discard ends in silence | **A clear end:** a short closing email, no more requests for documents once nothing is open, and an opt-in to be considered for other vacantes (item 27) |
| Her data can be erased by a stale staff form; her contact can vanish when a recruiter leaves | **Her data is safe:** no lost updates (item 2); a recruiter's departure hands her to a named person (items 1, 3) |
| Her name reaches the client at Apto whether or not she accepted the aviso | **Control over her data:** a versioned aviso, a separate consent before she is presented to a client, and a real ARCO channel (item 5) |
| One checklist for two applications, with no vacante name | **One list per process,** and validated documents reused across them (item 11) |

### 11.2 The client

| Today | With the backlog |
|---|---|
| A clean, mobile-friendly portal: vacantes with counters, the Responsable's phone, initials before Apto, the full name from Apto on, a comment thread, the start date after the hire (D105) | **Is told when something happens:** a daily digest of presented candidates, replies and hires, with unread markers in the portal (item 14) |
| Never emailed after the invitation | **Decides inside the portal:** «Me interesa · Agendar entrevista · No me interesa», feeding the agency's reasons and the interview form (item 15) |
| «Documentos 75 %» that may be blank PDFs | **Can trust the numbers:** «2 de 4 validados», expiry dates that mean something, and missing documents named before the start date (items 6, 7, 26) |
| Sees «Pausada» / «Cancelada» with no reason; a duplicated vacante can appear with no Responsable | **Sees why and who:** the status reason and a Responsable on every vacante (items 3, 4, 21) |
| Cannot see what she ordered | **Sees her job order:** sueldo, horario, prestaciones and documents required (item 30) |
| Nothing after the start date | **Gets the agency's after-care:** start confirmation and an optional guarantee period with replacement (item 26) |

### 11.3 New requirements and benefits a staffing agency should offer candidates

Drawn from the research summary of operational staffing practice in Mexico (§1). Each one is checked against D101:
the candidate becomes **the client's** employee, so nothing on payroll, banking or employment belongs here.

| Requirement or benefit | What it gives the candidate | Fits D101? |
|---|---|---|
| **WhatsApp updates:** two-way templates per stage (confirmation, interview, missing documents, result) | The channel hourly workers actually read; fewer no-shows | **Yes.** Recruiting messages only. SPEC puts WhatsApp out of v1, so this is an owner decision; `wa.me` links (item 25) are the free first step |
| **Interview reminders and attendance confirmation** (the day before, two hours before) | Fewer forgotten interviews; can reschedule instead of not showing | **Yes** (item 8) |
| **Self-scheduling** from slots the recruiter opens | Picks a time that fits a current job or childcare | **Yes**, a later step after item 8 |
| **Apply without an account** (public link or QR per vacante, phone first) | Applies in a minute from Facebook or a flyer; the recruiter stops typing every lead | **Yes**; needs the duplicate check by phone (item 19) |
| **Knock-out questions at apply:** shift, zone, age range, **debt with the vacante's «Banco de pago»** | Learns early that a job does not fit, before travelling to an interview; answers the owner's key concern (SPEC D10) | **Yes.** It screens; it never touches a bank account |
| **Job details before the interview:** salary, shift, benefits, site address with a map, what to bring | Arrives prepared and at the right place | **Yes**; same client-safe fields as item 30 |
| **Document help:** a checklist with examples, camera upload, automatic reminders, one document reused across processes | Fewer trips to deliver papers | **Yes** (items 11, 25) |
| **Transparent status and a closing message** | Knows where she stands and when to look elsewhere | **Yes** (items 4, 27) |
| **Talent pool consent:** «consider me for other vacantes» | Gets offered the next suitable job without reapplying | **Yes**, with LFPDPPP consent and retention rules |
| **Referral tracking and recognition** («Referido por») | Rewards workers who bring friends | **Yes** for tracking (item 39); a cash referral bonus is a business decision outside the platform |
| **Privacy rights:** versioned aviso, separate consent to share with the client, ARCO contact, refusal that does not cancel the application | Trust; a legal requirement under LFPDPPP 2025 | **Yes** (item 5) |
| **Guarantee period and replacement** | Indirect: a hire that fails early is handled by the agency without blame on the worker; the client is the main beneficiary | **Yes** as a recruiting record (start confirmed, fall-off within N days); the replacement is a new recruiting process. It must not track the employee's employment, which belongs to the client |
| **IMSS registration within 5 business days, payroll account, payslips, attendance** | — | **No.** These are the employer's (the client's) duties. D101 and D102 keep them out of the candidate's app; at most, the hire email can tell the candidate to bring her NSS to the client |
| **«Convertir en empleado» or any link to Personal** | — | **No.** Removed by D101; do not reintroduce |
