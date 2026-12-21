import { inject, Injectable } from '@angular/core';
import { API_CLIENT, liveQuery, uploadPersonDocument } from '@platform/ui';
import { requiredDocuments } from '@platform/ui/document-status';
import type {
  CatalogsDto,
  OtherApplicationDto,
  CloseRemainingResultDto,
  ReasonDto,
  ExpiringDocumentDto,
  AssignmentRole,
  CandidateDetailDto,
  CandidateInvitationResultDto,
  CandidateListItemDto,
  ChecklistItemDto,
  CreateCandidateRequest,
  DocumentChecklistDto,
  InterviewDto,
  InterviewOptionsDto,
  MyDayDto,
  InterviewRequest,
  MoveStageResultDto,
  NoteDto,
  OpeningCommentDto,
  OpeningDetailDto,
  OpeningEventDto,
  OpeningListItemDto,
  OpeningOptionDto,
  OpeningRequest,
  PersonDocumentDto,
  PersonDto,
  PersonSummaryDto,
  DuplicatePersonDto,
  DocumentsReminderResultDto,
  RecruiterDetailDto,
  RecruiterSummaryDto,
  StaffOptionDto,
  TimelineEntryDto,
} from './api-types';
import type { CandidateStage, OpeningStatus } from './recruiting-labels';

/** PLAN D147: the four reason catalogs. */
export type ReasonKind = ReasonDto['kind'];

/**
 * The hire warning (PLAN D114): the required documents not in yet (none, rejected or expired) and those delivered that nobody
 * validated, by name.
 */
export function hireDocumentWarning(list: Pick<DocumentChecklistDto, 'items'>): {
  missing: string[];
  unreviewed: string[];
} {
  const { missing, unreviewed } = requiredDocuments(list.items);
  return { missing, unreviewed };
}

/**
 * Reclutamiento's calls to `/v1`. Every list is already scoped by the API (a Reclutador, or cover mode via X-Acting-For,
 * only gets her vacantes); queries are live and re-run on the tags the mutations return.
 */
@Injectable({ providedIn: 'root' })
export class OpeningsRepository {
  private readonly api = inject(API_CLIENT);

  list(clientId?: () => string | null) {
    return liveQuery(
      () =>
        this.api.get<OpeningListItemDto[]>(
          '/v1/openings',
          clientId?.() ? { clientId: clientId()! } : undefined,
        ),
      ['openings'],
    );
  }

  options() {
    return liveQuery(() => this.api.get<OpeningOptionDto[]>('/v1/openings/options'), ['openings']);
  }

  detail(id: () => string) {
    return liveQuery(
      () => this.api.get<OpeningDetailDto>(`/v1/openings/${id()}`),
      ['openings', 'candidates'],
    );
  }

  events(id: () => string) {
    return liveQuery(
      () => this.api.get<OpeningEventDto[]>(`/v1/openings/${id()}/events`),
      ['openings', 'candidates'],
    );
  }

  comments(id: () => string) {
    return liveQuery(
      () => this.api.get<OpeningCommentDto[]>(`/v1/openings/${id()}/comments`),
      ['openings'],
    );
  }

  /** A one-off read (dialogs), not a live query. */
  get(id: string): Promise<OpeningDetailDto> {
    return this.api.get(`/v1/openings/${id}`);
  }

  save(id: string | null, body: OpeningRequest): Promise<OpeningDetailDto> {
    return id ? this.api.put(`/v1/openings/${id}`, body) : this.api.post('/v1/openings', body);
  }

  changeStatus(
    id: string,
    status: OpeningStatus,
    reason: string | null,
  ): Promise<OpeningDetailDto> {
    return this.api.post(`/v1/openings/${id}/status`, { status, reason });
  }

  assign(id: string, userIds: string[], role: AssignmentRole): Promise<OpeningDetailDto> {
    return this.api.post(`/v1/openings/${id}/recruiters`, { userIds, role });
  }

  makeLead(id: string, userId: string): Promise<OpeningDetailDto> {
    return this.api.post(`/v1/openings/${id}/recruiters/${userId}/lead`);
  }

  remove(id: string, userId: string, newLeadId: string | null): Promise<OpeningDetailDto> {
    return this.api.post(`/v1/openings/${id}/recruiters/${userId}/remove`, { newLeadId });
  }

  /** `candidateId`: the candidate of the vacante the message is about («Sobre», PLAN D145). */
  postComment(id: string, body: string, visibleToClient: boolean, candidateId: string | null = null): Promise<OpeningCommentDto> {
    return this.api.post(`/v1/openings/${id}/comments`, { body, visibleToClient, candidateId });
  }
}

@Injectable({ providedIn: 'root' })
export class RecruitersRepository {
  private readonly api = inject(API_CLIENT);

  list() {
    return liveQuery(
      () => this.api.get<RecruiterSummaryDto[]>('/v1/recruiters'),
      ['recruiters', 'users'],
    );
  }

  detail(id: () => string) {
    return liveQuery(
      () => this.api.get<RecruiterDetailDto>(`/v1/recruiters/${id()}`),
      ['recruiters', 'openings', 'users'],
    );
  }

  staff() {
    return liveQuery(() => this.api.get<StaffOptionDto[]>('/v1/staff'), ['users']);
  }

  assignOpenings(
    id: string,
    openingIds: string[],
    role: AssignmentRole,
  ): Promise<RecruiterDetailDto> {
    return this.api.post(`/v1/recruiters/${id}/openings`, { openingIds, role });
  }
}

@Injectable({ providedIn: 'root' })
export class CandidatesRepository {
  private readonly api = inject(API_CLIENT);

  list(openingId?: () => string | null) {
    return liveQuery(
      () =>
        this.api.get<CandidateListItemDto[]>(
          '/v1/candidates',
          openingId?.() ? { openingId: openingId()! } : undefined,
        ),
      ['candidates'],
    );
  }

  detail(id: () => string) {
    return liveQuery(
      () => this.api.get<CandidateDetailDto>(`/v1/candidates/${id()}`),
      ['candidates', 'people'],
    );
  }

  /** «Resumen para el cliente» (PLAN D154): empty clears it. */
  setClientSummary(id: string, summary: string | null): Promise<CandidateDetailDto> {
    return this.api.put(`/v1/candidates/${id}/client-summary`, { summary });
  }

  /** «Reenviar invitación» to the Candidates app (PLAN D77). */
  invite(id: string): Promise<CandidateInvitationResultDto> {
    return this.api.post(`/v1/candidates/${id}/invitation`);
  }

  /** «Recordar documentos pendientes» (PLAN D134): 409 when nothing is missing, the process ended or it was sent today. */
  remindDocuments(id: string): Promise<DocumentsReminderResultDto> {
    return this.api.post(`/v1/candidates/${id}/documents-reminder`);
  }

  history(id: () => string) {
    return liveQuery(
      () => this.api.get<TimelineEntryDto[]>(`/v1/candidates/${id()}/history`),
      ['candidates'],
    );
  }

  /** «Otras postulaciones» of the person (PLAN D148): a link only in scope, never their notes. */
  otherApplications(id: () => string) {
    return liveQuery(
      () => this.api.get<OtherApplicationDto[]>(`/v1/candidates/${id()}/other-applications`),
      ['candidates'],
    );
  }

  /** The same, read once (the hire dialog, PLAN D148). */
  listOtherApplications(id: string): Promise<OtherApplicationDto[]> {
    return this.api.get<OtherApplicationDto[]>(`/v1/candidates/${id}/other-applications`);
  }

  /** A person's applications, for «Ya está en proceso en … con …» at capture (PLAN D148). */
  applicationsOf(personId: string): Promise<OtherApplicationDto[]> {
    return this.api.get<OtherApplicationDto[]>(`/v1/candidates/of-person/${personId}`);
  }

  notes(id: () => string) {
    return liveQuery(() => this.api.get<NoteDto[]>(`/v1/candidates/${id()}/notes`), ['candidates']);
  }

  interviews(id: () => string) {
    return liveQuery(
      () => this.api.get<InterviewDto[]>(`/v1/candidates/${id()}/interviews`),
      ['candidates'],
    );
  }

  /** PLAN D142: the vacante client's sites («Lugar») and contacts («Con el cliente»). */
  interviewOptions(id: () => string) {
    return liveQuery(() => this.api.get<InterviewOptionsDto>(`/v1/candidates/${id()}/interview-options`), ['clients']);
  }

  /** A one-off read of the interviews (a move to Entrevista checks for an upcoming one, PLAN D142). */
  /** One candidate, once (not live): Mi día's «Asistió» needs its stage (UX inspection T3). */
  get(id: string): Promise<CandidateDetailDto> {
    return this.api.get(`/v1/candidates/${id}`);
  }

  listInterviews(id: string): Promise<InterviewDto[]> {
    return this.api.get(`/v1/candidates/${id}/interviews`);
  }

  create(body: CreateCandidateRequest): Promise<CandidateDetailDto> {
    return this.api.post('/v1/candidates', body);
  }

  update(
    id: string,
    body: { source: string; offeredSalary: string | null; comments: string | null },
  ): Promise<CandidateDetailDto> {
    return this.api.put(`/v1/candidates/${id}`, body);
  }

  /**
   * The required documents of the candidate's checklist still missing and still unreviewed; the hire dialog lists them but
   * never blocks (owner, 2026-11-25; PLAN D114).
   */
  async hireDocumentWarning(id: string): Promise<{ missing: string[]; unreviewed: string[] }> {
    const c = await this.api.get<CandidateDetailDto>(`/v1/candidates/${id}`);
    const list = await this.api.get<DocumentChecklistDto>(
      `/v1/people/${c.person.id}/documents`,
      c.documentTemplateId ? { templateId: c.documentTemplateId } : undefined,
    );
    return hireDocumentWarning(list);
  }

  /** «¿Se presentó?» (PLAN D150): «Ingreso confirmado» or «No se presentó». */
  recordStart(id: string, showedUp: boolean): Promise<CandidateDetailDto> {
    return this.api.post(`/v1/candidates/${id}/start`, { showedUp });
  }

  /** «Cerrar a los demás» on a Cubierta vacante (PLAN D150). */
  closeRemaining(openingId: string): Promise<CloseRemainingResultDto> {
    return this.api.post(`/v1/openings/${openingId}/close-remaining`, {});
  }

  /**
   * `reasonId`: a motivo of the No apto / Descartado catalogs (PLAN D147); `reason` its «Otro» text or another move's motivo.
   * `closeOtherApplications`: the hire closes the person's other open applications (PLAN D148).
   */
  move(
    id: string,
    stage: CandidateStage,
    reason: string | null,
    hiredAt: string | null,
    reasonId: string | null = null,
    closeOtherApplications = false,
  ): Promise<MoveStageResultDto> {
    return this.api.post(`/v1/candidates/${id}/stage`, { stage, reason, hiredAt, reasonId, closeOtherApplications });
  }

  /** The active motivos of a reason catalog, in order (PLAN D147). */
  async reasons(kind: ReasonKind): Promise<ReasonDto[]> {
    const catalogs = await this.api.get<CatalogsDto>('/v1/catalogs');
    return catalogs.reasons.filter((r) => r.kind === kind && r.isActive);
  }

  saveNote(
    id: string,
    noteId: string | null,
    contentHtml: string,
    contentJson: string | null,
  ): Promise<NoteDto> {
    const body = { contentHtml, contentJson };
    return noteId
      ? this.api.put(`/v1/candidates/${id}/notes/${noteId}`, body)
      : this.api.post(`/v1/candidates/${id}/notes`, body);
  }

  deleteNote(id: string, noteId: string): Promise<void> {
    return this.api.delete(`/v1/candidates/${id}/notes/${noteId}`);
  }

  saveInterview(
    id: string,
    interviewId: string | null,
    body: InterviewRequest,
  ): Promise<InterviewDto> {
    return interviewId
      ? this.api.put(`/v1/candidates/${id}/interviews/${interviewId}`, body)
      : this.api.post(`/v1/candidates/${id}/interviews`, body);
  }
}

/** The people registry and document vault as the candidate screens use them (SPEC §3.1–3.2). */
@Injectable({ providedIn: 'root' })
export class PeopleRepository {
  private readonly api = inject(API_CLIENT);

  search(text: string): Promise<PersonSummaryDto[]> {
    return this.api.get('/v1/people', { search: text });
  }

  /** PLAN D131: same CURP, RFC, celular or correo (`matchedOn`: curp, rfc, phone, email). */
  duplicates(query: { curp?: string; rfc?: string; phone?: string; email?: string }): Promise<DuplicatePersonDto[]> {
    return this.api.get('/v1/people/duplicates', query);
  }

  get(id: string): Promise<PersonDto> {
    return this.api.get(`/v1/people/${id}`);
  }

  /** Resolves to undefined while the person is not known yet; call `reload()` once it is. */
  checklist(personId: () => string | null, templateId: () => string | null) {
    return liveQuery(() => {
      const id = personId();
      return id
        ? this.api.get<DocumentChecklistDto | undefined>(
            `/v1/people/${id}/documents`,
            templateId() ? { templateId: templateId()! } : undefined,
          )
        : Promise.resolve(undefined);
    }, ['documents', 'people']);
  }

  upload(
    personId: string,
    item: ChecklistItemDto,
    file: File,
    onProgress?: (f: number) => void,
  ): Promise<PersonDocumentDto> {
    return uploadPersonDocument(this.api, personId, item.documentTypeId, file, onProgress);
  }

  /** `seenStatus` is what the page showed: a document decided since answers 409 (PLAN D116); the dates per D115. */
  validate(
    document: Pick<PersonDocumentDto, 'id' | 'status'>,
    dates: { issuedAt?: string | null; expiresAt?: string | null } = {},
  ): Promise<PersonDocumentDto> {
    return this.api.post(`/v1/documents/${document.id}/validate`, {
      seenStatus: document.status,
      issuedAt: dates.issuedAt ?? null,
      expiresAt: dates.expiresAt ?? null,
    });
  }

  /**
   * The answer's `candidateEmailed` says whether the candidate was told (PLAN D117). `reasonId`: a motivo of «Motivos de rechazo de
   * documento» (PLAN D147); `reason` its «Otro» text.
   */
  reject(
    document: Pick<PersonDocumentDto, 'id' | 'status'>,
    reason: string | null,
    reasonId: string | null = null,
    note: string | null = null,
  ): Promise<PersonDocumentDto> {
    return this.api.post(`/v1/documents/${document.id}/reject`, {
      reason,
      reasonId,
      note,
      seenStatus: document.status,
    });
  }

  url(documentId: string, download: boolean): Promise<{ url: string }> {
    return this.api.get(
      `/v1/documents/${documentId}/url`,
      download ? { download: 'true' } : undefined,
    );
  }
}

/** «Mi día» (PLAN D142): the recruiter's work queue, scoped by the API (cover mode included). */
@Injectable({ providedIn: 'root' })
export class MyDayRepository {
  private readonly api = inject(API_CLIENT);

  day() {
    return liveQuery(() => this.api.get<MyDayDto>('/v1/my-day'), ['candidates', 'openings', 'people', 'documents']);
  }
}

/** Inicio: the documents about to expire (the counts come from the lists the other screens read). */
@Injectable({ providedIn: 'root' })
export class DashboardRepository {
  private readonly api = inject(API_CLIENT);

  expiringDocuments() {
    return liveQuery(
      () => this.api.get<ExpiringDocumentDto[]>('/v1/dashboard/expiring-documents'),
      ['people'],
    );
  }
}
