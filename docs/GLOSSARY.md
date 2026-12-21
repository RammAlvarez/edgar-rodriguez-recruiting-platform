# Glossary — Spanish UI terms ↔ English identifiers

Docs and code are in English; the product UI, catalogs and domain vocabulary are Spanish (es-MX) (SPEC header). This table maps the
two so neither has to be guessed. When a term is missing, add it here in the same change that introduces it.

## People and roles

| UI term (es-MX) | Identifier | Notes |
|---|---|---|
| Administrador | `UserRole.Administrator` | Everything, limited by *permisos* (`PermissionModule` grants, optionally scoped to one client). |
| Reclutador | `UserRole.Recruiter` | Only the vacantes assigned to them. |
| Cliente | `UserRole.Client` | Clients-app user, scoped to its own `client_id`. |
| Candidato | candidate | Candidates-app user, created when a recruiter captures a candidate with an email; not a managed *Usuario*. |
| Persona | `Person` | The people registry shared by candidates and employees. Reclutamiento and Nómina stay separate businesses (D101). |
| Empleado | `Employee` | Personal (Nómina) only; never created from a candidate (D101). |

## Reclutamiento

| UI term | Identifier | Notes |
|---|---|---|
| Vacante | job opening | A hire fills it (`filled`). |
| Candidatos | candidates | One application per person × vacante. |
| Etapa: Nuevo · Contactado · Entrevista · Apto · No apto · Contratado · Descartado | `CandidateStage`: `New` · `Contacted` · `Interview` · `Suitable` · `NotSuitable` · `Hired` · `Discarded` | *No apto* and *Descartado* need a reason; *Contratado* needs the fecha de ingreso. |
| Apto / Contratado | `is_suitable` / `is_hired` | Follow the stage. Leaving *Contratado* is Administrador-only, with a reason (D109). |
| Responsable (portal del cliente) | `leadRecruiterName` / `leadRecruiterPhone` | The vacante's lead recruiter as the client sees it (D112). |
| Mi avance | candidates app `postulacion` tab (`ApplicationPage`) | The first tab of the app «Mi postulación»: stage, interview, contact (UX inspection §4). |
| Te acompaña (Mi postulación) | `recruiterName` / `recruiterPhone` / `recruiterEmail` | The candidate's recruiter (D112). |
| Celular (Mi perfil, usuario) | `users.phone` | Staff phone shown to clients and candidates (D104). |
| «Alguien más cambió estos datos» | row version, `version` (`people.xmin`), 409 `…/problems/stale` | A person edited from a stale form (Datos personales, Mi perfil); the app reloads instead of overwriting (D121). |
| Reclutador que recibe su trabajo · Recibiste el trabajo de … | `replacementRecruiterId`, `IRecruiterHandover`, `UserWorkloadDto`, `NotificationKind.WorkReassigned` | Deactivating a recruiter with work in process hands her líder roles, open candidates and pending interviews (`pendingInterviews`) to another one (D122). |
| Solo consulta (Ver como reclutador de alguien inactivo) | `AccessMessages.CoverModeReadOnly`, `AuthenticationMiddleware.ReadStylePosts` | Cover mode of an inactive recruiter: reads only, exports and downloads included (D122). |
| Recibida · Contactado · Entrevista · Seleccionado · Contratado / Concluido | `ApplicationStep` + `ApplicationOutcome` | The candidate's tracker; *Seleccionado* = Apto, *Concluido* = closed without a reason (D77). |
| En pausa (Mi postulación, portal del cliente) | `ApplicationOutcome.Paused`, `OpeningStatus.Paused` | The candidate reads «La vacante está en pausa por ahora…» with no interview; staff still say «Pausada» (D118). |
| Motivo (de la pausa o cancelación, portal del cliente) | `statusReason` | The reason staff typed, shown to the client while the vacante is paused or cancelled (D118). |
| Resultado de la entrevista: Pendiente · Asistió · No se presentó · Cancelada | `InterviewOutcome`: `Pending` · `Attended` · `NoShow` · `Cancelled` | «Cancelada» emails the candidate a notice (D119). |
| Recordatorio de entrevista | job `interview-reminders`, `reminder_sent_at` | The day-before email (D119). |
| Cerrados (Kanban) · Ver / Ocultar | `CLOSED_STAGES`, `kanbanPlace` | No apto and Descartado in one narrow column, each still a drop zone (D143). |
| Mover a… (tarjeta) | `Kanban.moveTo`, `moveTargets` | The keyboard way to move a card (D143). |
| Datos de la vacante (pestaña) | `?tab=datos` | The vacante's details, moved from below the board (D143). |
| Visible para el cliente · N usuarios / Oculta al cliente (chip) | `visibleToClient`, `OpeningDetailDto.clientPortalUsers`, `visibilityChip` | Whether the vacante shows in the client's portal, and to how many active portal users (D144). |
| Me interesa · Agendar entrevista · No me interesa (portal) | `ClientResponseKind`: `Interested` · `InterviewRequested` · `NotInterested`, `client_candidate_responses`, `POST /v1/client-portal/candidates/{id}/response` | The client's answer per presented candidate; the latest is in force (D145). |
| Motivo de «No me interesa» · Otro | `ReasonKind.ClientDecline`, `responseReasons`, `reason`, `other_reason` | The active list of Catálogos plus «Otro» with its text (D145, D147). |
| Motivos de No apto · de Descartado · de rechazo de documento · de «No me interesa» (Catálogos) · Otro · Lo usa la plataforma | `reasons` (`Reason`, `ReasonKind`, `Reason.Code`), `/v1/catalogs/reasons`, `reasonId`, `ReasonDialog` | The motivo lists; «Otro» asks for the text; rows with a code are the platform's (D147). |
| Tu respuesta (portal) · Le interesa al cliente · El cliente pide entrevista · No le interesa al cliente (staff) | `CLIENT_RESPONSE` (`@platform/shared`), `CandidateListItemDto.clientResponse`, `CandidateDetailDto.clientResponses` | How each side reads the answer (D145). |
| Respuestas del cliente (Mi día) | `MyDayDto.clientResponses` | Answers on an Apto nobody acted on yet (D145). |
| No le interesó al cliente (Motivos de pérdida) | `StageFunnelReportDto.clientDeclines` | The client's «No me interesa» by motivo in the Embudo (D145). |
| Resumen diario (cliente) · Recibir resumen diario | job `client-digest` (`ClientDigestJob`, `ClientDigest`), `users.client_daily_digest`, `users.client_digest_through`, `/v1/client-portal/preferences` | The client's daily email with news of their vacantes; opt-out in the account menu (D146). |
| N candidatos sin revisar · N mensajes nuevos · Sin revisar (portal) | `ClientOpeningDto.newCandidates` / `newReplies`, `ClientCandidateDto.isNew`, `client_opening_visits`, `newsBadges` | Since the user last opened the vacante (D146); «sin revisar», not «nuevo», since D156. |
| Fuentes de reclutamiento (Catálogos) · Fuente · ¿Cuál? (Otro) · Referido | `recruiting_sources` (`RecruitingSource`, `RecruitingSourceDto`, `RecruitingSources`), `/v1/catalogs/sources`, `sourceId`, `sourceDetail`, `candidates.source` / `source_detail` | The fuente is a catalog row stored by its name; «Otro» asks what it was, «Referido» asks «Referido por» (D153). |
| Resumen para el cliente | `candidates.client_summary`, `PUT /v1/candidates/{id}/client-summary`, `ClientCandidateDto.summary` | What the client reads next to an identified candidate's name (D154). |
| Guardar y capturar otro | `CandidatePanel.save(true)` | Keeps the vacante, fuente and sueldo for the next capture (D155). |
| No encontramos a nadie con «…». Crear nueva persona | `prefillFromSearch`, `CandidatePanel.createFromSearch` | A search with no match opens the capture with what was typed (D155). |
| Asistió · No se presentó (Mi día, Entrevistas) | `InterviewFlow.recordResult` | The result of a past interview in place (D155). |
| Fecha · Hora (entrevista) | `timeOptions`, `scheduledFrom` | Separate fields; the hour every 30 minutes (D155). |
| ¿Solo trae el año? (Validar) | `PromptData.yearShortcut`, `endOfYear` | Fills «Vigente hasta» with 31/12 of that year (D155). |
| Comentario para la persona (Rechazar) | `RejectDocumentRequest.note`, `ReasonData.noteLabel` | Read after the motivo: «Vencido: tiene más de 3 meses» (D155). |
| Cubierta en N días · Entrevista con el reclutador · Entrevistado por el reclutador el (portal) | `openForText`, `interviewLabel` | Portal wording (D156). |
| Enviado a … (toast) | `OpeningCommentDto.clientRecipients` / `clientSees`, `replyToast` | Who will hear of a staff reply (D146). |
| Sobre (comentario) | `opening_comments.candidate_id`, `candidateName` | The candidate a message is about (D145). |
| Datos de la vacante (portal del cliente) | `ClientOpeningTermsDto`, `ClientOpeningDetailDto.terms` | The client-safe terms of the job order; never Sexo or Edad (D144). |
| Otras postulaciones · Ya está en proceso en … con … | `OtherApplicationDto`, `GET /v1/candidates/{id}/other-applications`, `GET /v1/candidates/of-person/{personId}`, `inProcessWarning` | A person's other applications; a link only in scope, never their notes (D148). |
| Cerrar sus otras postulaciones (Contratado en otra vacante) · fue contratado en … | `MoveStageRequest.closeOtherApplications`, `Reason.HiredElsewhereCode`, `NotificationKind.HiredElsewhere`, `HireDialog` | The hire's offer to close the others, and the bell to their recruiters (D148). |
| Gracias por tu interés (correo de cierre) · cierre del proceso | `CandidateEmails.ClosedAsync`, kind `closed` | The candidate's closing note for No apto / Descartado, without the reason; bolsa de talento or legal retention (D151). |
| Para <vacante> · No necesitas subir documentos por ahora (Mis documentos) | `CandidateDocumentsDto` (`checklists`, `canUpload`, `hired`), `noUploadNote`, `checklistTitle` | One checklist per open application; read-only with none open (D151). |
| ¿Se presentó? · Ingreso confirmado · No se presentó (a su ingreso) | `POST /v1/candidates/{id}/start` (`StartRequest.showedUp`), `start_confirmed_at`, `OpeningEventKind.StartConfirmed` / `StartNoShow`, `NotificationKind.StartToConfirm`, `MyDayDto.startsToConfirm`, `Reason.NoShowCode`, `Candidate.HireFromHistory` (`hire_from_history`) | After the fecha de ingreso (D150); asked from the day after it, never for hires already Contratado when the feature shipped. |
| Cerrar a los demás · Vacante cubierta (motivo) | `POST /v1/openings/{id}/close-remaining` (`CloseRemainingResultDto`), `Reason.OpeningFilledCode` | The leftover applications of a Cubierta vacante (D150). |
| Falta entregar (portal) | `ClientCandidateDto.missingDocuments`, `missingDocumentsText` | A hire's required documents still missing, by name (D150). |
| Capturados · Presentados (Apto) | `candidatesCaptured` / `captured`, `candidatesPresented` / `presented`, `candidates_reached_suitable`, `reached_suitable` | Every application vs those that ever reached Apto; conversion = contratados ÷ presentados (D149). |
| Día de la contratación · Días promedio al ingreso | `Candidate.HireDecidedOn` (`hire_decided_on`), `SourceRowDto.avgDaysToStart` (`days_to_start`) | Time-to-hire ends at the move to Contratado; the start is a separate figure (D149). |
| Desactivar cliente · Pausar sus vacantes abiertas · Desactivar a sus usuarios del portal · Cliente inactivo (motivo) | `GET /v1/clients/{id}/deactivation-impact`, `POST /v1/clients/{id}/deactivate` (`DeactivateClientRequest`), `DeactivateClientDialog`, `ClientDeactivationImpactDto.portalUserCount` / `payrollGroups` / `payrollEmployees`, `IClientPayrollFootprint` | The client's deactivation and its optional effects (D152); its Nómina side is only counted. |
| Otra vacante | `OtherApplicationDto.openingName` null, `otherOpeningName` | Another application out of the caller's scope, unnamed (D148 after review round 1, as D124). |
| No pudimos cargar la página · Reintentar | `RetryPage` (`/reintentar?volver=`), `retryTree`, `safeReturnUrl` | A guard that could not reach the API (network, 5xx, 429; D128, review rounds 1 and 2); 401 → «Entrar», 403 → «Sin acceso», another 4xx → a toast. |
| Mi día | `/mi-dia`, `GET /v1/my-day` (`MyDayDto`), `MyDayPage` | The recruiter's start screen and work queue (D142). |
| Entrevistas de hoy y mañana · Entrevistas sin resultado | `MyDayDto.interviews` / `awaitingResult` | Pending interviews today/tomorrow (Monterrey); pending ones before today (D142). |
| Documentos por revisar | `MyDayDto.documentsToReview` | Current versions «Entregado» of people with an open application in scope (D142). |
| Comentarios del cliente sin responder | `MyDayDto.unansweredComments`, `ClientComments.UnansweredAsync` | The client wrote after the team's last reply visible to the client (D141, D142). |
| Candidatos detenidos | `MyDayDto.stalled`, `MyDayEndpoints.StalledDays` (5) | Open applications with no stage change for 5 days or more (D142). |
| Pendientes de autorización (Mi día) | `MyDayDto.pendingAuthorization` | Apto or Contratado without the client-transfer consent (D129, D142). |
| En esta etapa N d · Última actividad | `CandidateListItemDto.stageSince` / `lastActivityAt`, `OpeningListItemDto.lastActivityAt` | Stage age and the latest activity in «Mis candidatos» / «Mis vacantes» (D142). |
| Activas (Mis vacantes, Mis candidatos) | `isActiveOpening`, `isActiveApplication` | The default filter: vacantes abiertas o en proceso; applications not Contratado, No apto or Descartado (D142). |
| Avisos de … · Solo lectura | `GET /v1/notifications` with `X-Acting-For`, `NotificationEndpoints.CoverModeReadOnly` | The covered recruiter's bell in «Ver como reclutador» (D141). |
| volvió a subir … (antes rechazado) | `CandidateDocumentListener.UploadedAsync` | A new file after a rejection (D141). |
| Resumen diario de comentarios del cliente sin responder | `users.unanswered_comments_digest`, `NotificationKind.UnansweredComments`, `ClientComments.UnansweredAsync` | An Administrador's opt-in in «Mi perfil» → «Avisos» (D141). |
| Con el cliente · Contacto del cliente | `interviews.with_client`, `client_contact_id`, `InterviewOptionsDto.contacts` | The client's people interview, optionally a named contact of the vacante's client (D140). |
| Lugar (sitios del cliente) | `InterviewOptionsDto.sites` (`InterviewSiteDto.label`) | «Programar entrevista» offers the client's active sites; free text still allowed (D140). |
| «… asistió. ¿Lo mueves a Apto o No apto?» · «… no se presentó. ¿Reprogramas o lo descartas?» | `nextStepAfterResult` (`InterviewFlow`) | What a new result proposes; never automatic (D140). |
| «… quedó en Entrevista sin entrevista programada.» | `noInterviewWarning`, `StageMove.scheduleAfterMove` | «Programar entrevista» closed after a move to Entrevista (D140). |
| «Ojo: … ya tiene una entrevista …» | `InterviewDto.clash` (`InterviewClashDto`) | Another pending interview of the person within an hour (D120); `openingName` when the vacante is in the caller's scope, else `recruiterName` («con otra persona del equipo (…)», D124). |
| Fecha de ingreso | `hiredAt` | Shown to the client and the candidate after a hire (D105). |
| Buscar persona ya capturada | existing `personId` on «Nuevo candidato» | Reuses a person of the registry for another vacante. |
| Marcar resultado | `InterviewOutcome` (`pending` · `attended` · `no_show`) | Closes an interview. |
| Predeterminada | `isDefault` | Template or benefit chosen by default. |
| Permisos | `PermissionModule` grants | An Administrador grants only the ones they hold (D67, D108). |
| Define tu contraseña | `/entrar/contrasena?codigo=…` | The staff invitation's page in the admin app (D113). |
| Pendiente · Entregado (staff) / En revisión (candidato) · Validado · Rechazado · Vencido | `DocumentStatus`: none · `delivered` · `validated` · `rejected` · `expired` | *Vencido* is read from `expiresAt`, not stored; it counts as missing (D114, D115). |
| Documentos validados: N % | `completeness` / `documentsCompleteness` | Required documents validated and not expired (D114). |
| Documentos (Personal) | `EmployeeListItemDto.documentsCompleteness` ← `delivered_completeness` | Nómina → Personal: required documents delivered or validated, no expiry check (D123). |
| N entregados · N validados | `requiredDocuments()` (`@platform/ui/document-status`) | Staff checklist summary (D114). |
| Vigente hasta / Fecha de emisión | `expiresAt` / `issuedAt` on `ValidateDocumentRequest` | Asked at «Validar»; *Fecha de emisión* for a fixed validity (`validityDays`) (D115). |
| Validado por … · fecha | `reviewedByName` · `validatedAt` | Staff only (D116). |
| Alguien más ya revisó este documento | 409 on `seenStatus` mismatch or a lost `xmin` race (`PersonDocument.RowVersion`) | Stale validate / reject (D116). |
| Falta el estado que mostraba la página | `DocumentEndpoints.SeenStatusRequired` (400 on `seenStatus`) | Validate / reject without `seenStatus` (D116). |
| Se envió / No se envió correo al candidato | `candidateEmailed` | On the reject answer (D117). |
| Aviso de privacidad (integral) · Avisos de privacidad (Catálogos) | `PrivacyNotice` (`privacy_notices`), `PrivacyAudience` `candidate` / `client`, `/aviso-de-privacidad` | Versioned per audience, never edited in place; the highest version is current; public page without sign-in (D128, D130). |
| Actualizamos nuestro aviso de privacidad | `PrivacyStatusDto.accepted` false with `acceptedVersion` set | A newer version than the one accepted: the portal asks again (D128). |
| Aviso simplificado | `PrivacyNotices.Simplified` | The short notice in the invitation emails, linking the full one (art. 16, D130). |
| Autorización de transferencia · Pendiente de autorización (del candidato) | `clientTransfer` (`privacy_notice_acceptances.client_transfer`), `clientTransferAuthorized`, `ClientCandidateDto.pendingAuthorization` | The candidate lets the vacante's company see name, sueldo, interview, documents % from Apto; without it, initials (D129). |
| Bolsa de talento | `talentPool` | Optional consent to keep the profile for other vacantes (D129). |
| Mis autorizaciones | `ConsentsCard` (Mi perfil) | Changes the two optional consents; adds an acceptance row (D129). |
| Acepta el aviso de privacidad para continuar | `PrivacyNotices.AcceptFirst`, 403 `…/problems/privacy-notice` | A Cliente user's data routes before accepting the current aviso (D128). |
| Faltan datos por completar | `hasPlaceholders` | The aviso text still has «[…]» placeholders (D128). |
| Correo al candidato · Recordar documentos pendientes | `POST /v1/candidates/{id}/documents-reminder`, `CandidateReminders` | Emails the missing, rejected or expired required documents; once per 24 h per application (D134). |
| Correos enviados (Historial) | `candidate_emails`, `TimelineKind.Email` | Kind and address of every email to the candidate, never the body (D134). |
| Referido por | `Candidate.ReferredBy` | Who referred the candidate; only with fuente *Referido* (D134). |
| Llamar · WhatsApp | `phoneLinks`, `<ui-phone>` | `tel:` / `wa.me` links beside a phone; no WhatsApp integration (D127, D134). |
| Cambiar contraseña | `POST /v1/me/password-email`, `PasswordChangeEmail` | Staff «Mi perfil»: emails the «Define tu contraseña» link (D138). |
| Perfil completo (campana) | `NotificationKind.ProfileCompleted` | The candidate filled CURP, RFC, NSS and address for the first time (D136). |
| Duplicar vacante · copia | `OpeningPanelData.copyOf`, `copyDraft` | A prefilled «Nueva vacante», hidden from the portal; staff see « · #2» (D133). |
| Verificación en dos pasos | MFA (TOTP) | Users column: *Activa* (`mfaEnabled`), *Requerida, sin activar* (`mfaRequired`), *No activada*. |

## Nómina

| UI term | Identifier | Notes |
|---|---|---|
| Grupo de nómina | `PayrollGroup` | Client × payroll scheme (period type, cutoff weekday, shift hours, rules). |
| Puesto | `Position` | Belongs to a group; keeps a rate history (`PositionRate`). |
| Alta / Baja / Reingreso | create employee / `EmployeeStatus.Terminated` / `rehire` | Reingreso is a new employment. |
| Cambiar estatus | status period | `EmployeeStatus`: `Active`, `Vacation` (Vacaciones), `SickLeave` (Incapacidad), `Suspended` (Suspensión), `Terminated` (Baja). |
| Cambio de cliente / puesto | `assignment` | Audited. |
| Horario · Calendario de servicios | `WorkSchedule` · calendar | Weekly or one-off schedule at a client site. |
| Asistencia | attendance (`AttendanceStatus`) | Captured by site and date; locked after the group's lock time. |
| Presente · Incompleta · Falta | `Present` · `Partial` · `Absent` | |
| Descanso · Descanso laborado | `RestDay` · `RestDayWorked` | |
| Festivo · Festivo laborado | `Holiday` · `HolidayWorked` | |
| Incapacidad · Vacaciones | `SickLeave` · `Vacation` | Also attendance values. |
| Desbloquear | `attendance/unlock` | A change with a reason; Administrador whose grant covers every client. |
| Incidencia | `Incident` | Anything that changes pay besides attendance, e.g. `OVERTIME_DOUBLE` (horas extra dobles), `DEDUCTION` (descuento), `REST_DAY_WORKED`. |
| Retroactivo · Descuento | retroactive earning · deduction | |
| Prenómina | pre-payroll (`PayrollPeriod`, `PrepayrollLine`) | The weekly calculation; the golden workbook is SEM 38 (`docs/PLAN.md` D41). |
| Período / Semana N° | `PayrollPeriod` | Weekly period with a number. |
| Línea · Editar celda | `PrepayrollLine` · adjustment | A cell edit is saved as an *ajuste manual* with a reason. |
| Séptimo día · Prima dominical | seventh day · Sunday premium | Rules of the group (`seventhDayDivisor`, `sundayPremiumPct`). |
| SD bolsillo · SD IMSS | daily salary (pocket / IMSS) | Position rates; money is a string on the wire (D46). |
| Costo por hora | `hourlyRate` | |
| Cuenta de pago | payment account | Number encrypted (AES-GCM); only `last4` is ever returned. |
| Titular · Tercero | holder · third party | An account whose holder differs from the person is *de tercero*. |
| CLABE · Tarjeta | account type | Banks: Banorte / Banregio for the card requests. |
| Solicitar tarjeta · Tarjetas por solicitar | card request · card-request queue | `/v1/card-requests`. |
| Alta masiva | bulk-registration file | Banorte / Banregio files built from the card-request queue. |
| Archivos de pago | payment files | Bank layouts produced from a closed prenómina. |
| Cerrar captura | close capture | `PeriodStatus.Capturing` → `InReview`. |
| Pagado | `PeriodStatus.Paid` | A paid period is frozen. |
