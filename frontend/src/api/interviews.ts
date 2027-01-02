import { api, USE_GAS } from './client';
import { call } from './gasClient';
import type {
  CreateSlotsRequest,
  CreateSlotsResponse,
  Interview,
  InterviewStatus,
  Interviewer,
  InviteInterviewerRequest,
  PageResponse,
  Slot,
  UpdateInterviewerRequest,
} from '../types/api';

function mapGasInterview(iv: Partial<Interview> & { startAt: string; endAt: string }): Interview {
  const durationMinutes =
    iv.durationMinutes ??
    Math.max(
      1,
      Math.round((new Date(iv.endAt).getTime() - new Date(iv.startAt).getTime()) / 60_000),
    );
  return {
    id: iv.id ?? '',
    applicationId: iv.applicationId ?? '',
    roundNo: iv.roundNo ?? 1,
    status: (iv.status as InterviewStatus) ?? 'SCHEDULED',
    candidate: iv.candidate ?? { id: '', name: '' },
    interviewer: iv.interviewer ?? { id: '', name: '' },
    jobTitle: iv.jobTitle ?? '',
    startAt: iv.startAt,
    endAt: iv.endAt,
    durationMinutes,
    meetingLink: iv.meetingLink || null,
  };
}

export function listInterviewers(
  token: string,
  page = 0,
  size = 50,
): Promise<PageResponse<Interviewer>> {
  if (USE_GAS) {
    return call<PageResponse<Interviewer>>('interviewers.list', { page, size });
  }
  return api<PageResponse<Interviewer>>(`/interviewers?page=${page}&size=${size}`, {}, token);
}

export function inviteInterviewer(
  payload: InviteInterviewerRequest,
  token: string,
): Promise<Interviewer> {
  if (USE_GAS) {
    return call<Interviewer>('interviewers.invite', { ...payload });
  }
  return api<Interviewer>('/interviewers', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export function updateInterviewer(
  id: string,
  payload: UpdateInterviewerRequest,
  token: string,
): Promise<Interviewer> {
  if (USE_GAS) {
    return call<Interviewer>('interviewers.update', { id, ...payload });
  }
  return api<Interviewer>(
    `/interviewers/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token,
  );
}

export async function resendInterviewerInvite(
  id: string,
  token: string,
): Promise<{ inviteLink?: string } | void> {
  if (USE_GAS) {
    return call<{ inviteLink?: string } | null>('interviewers.resendInvite', { id }).then(
      (res) => res ?? undefined,
    );
  }
  return api<void>(`/interviewers/${id}/invite`, { method: 'POST' }, token);
}

export function createSlots(
  payload: CreateSlotsRequest,
  token: string,
): Promise<CreateSlotsResponse> {
  if (USE_GAS) {
    return call<CreateSlotsResponse>('slots.create', { ...payload });
  }
  return api<CreateSlotsResponse>('/slots', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export function listSlots(
  token: string,
  filter: { from?: string; to?: string; interviewerId?: string } = {},
): Promise<Slot[]> {
  if (USE_GAS) {
    return call<Slot[]>('slots.list', {
      from: filter.from || undefined,
      to: filter.to || undefined,
      interviewerId: filter.interviewerId || undefined,
    });
  }
  const params = new URLSearchParams();
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.interviewerId) params.set('interviewerId', filter.interviewerId);
  const qs = params.toString();
  return api<Slot[]>(`/slots${qs ? `?${qs}` : ''}`, {}, token);
}

export async function deleteSlot(id: string, token: string): Promise<void> {
  if (USE_GAS) {
    await call('slots.delete', { id });
    return;
  }
  return api<void>(`/slots/${id}`, { method: 'DELETE' }, token);
}

export function listApplicationSlots(
  applicationId: string,
  token: string,
  rescheduleInterviewId?: string | null,
): Promise<Slot[]> {
  if (USE_GAS) {
    return call<Slot[]>('slots.available', {
      applicationId,
      rescheduleInterviewId: rescheduleInterviewId || undefined,
    });
  }
  const qs = rescheduleInterviewId
    ? `?rescheduleInterviewId=${encodeURIComponent(rescheduleInterviewId)}`
    : '';
  return api<Slot[]>(`/applications/${applicationId}/slots${qs}`, {}, token);
}

export async function bookInterview(
  applicationId: string,
  slotId: string,
  token: string,
): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.book', { applicationId, slotId });
    return mapGasInterview(iv);
  }
  return api<Interview>(
    '/interviews',
    { method: 'POST', body: JSON.stringify({ applicationId, slotId }) },
    token,
  );
}

export async function listInterviews(
  token: string,
  filter: { status?: InterviewStatus | ''; from?: string; to?: string; page?: number; size?: number } = {},
): Promise<PageResponse<Interview>> {
  if (USE_GAS) {
    const res = await call<PageResponse<Interview>>('interviews.list', {
      status: filter.status || undefined,
      from: filter.from || undefined,
      to: filter.to || undefined,
      page: filter.page ?? 0,
      size: filter.size ?? 20,
    });
    return { ...res, items: res.items.map(mapGasInterview) };
  }
  const params = new URLSearchParams();
  if (filter.status) params.set('status', filter.status);
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.page !== undefined) params.set('page', String(filter.page));
  if (filter.size !== undefined) params.set('size', String(filter.size));
  const qs = params.toString();
  return api<PageResponse<Interview>>(`/interviews${qs ? `?${qs}` : ''}`, {}, token);
}

export async function getInterview(id: string, token: string): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.get', { id });
    return mapGasInterview(iv);
  }
  return api<Interview>(`/interviews/${id}`, {}, token);
}

export async function updateMeetingLink(
  id: string,
  meetingLink: string,
  token: string,
): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.updateMeetingLink', { id, meetingLink });
    return mapGasInterview(iv);
  }
  return api<Interview>(
    `/interviews/${id}`,
    { method: 'PATCH', body: JSON.stringify({ meetingLink }) },
    token,
  );
}

export async function rescheduleInterview(
  id: string,
  slotId: string,
  token: string,
): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.reschedule', { id, slotId });
    return mapGasInterview(iv);
  }
  return api<Interview>(
    `/interviews/${id}/reschedule`,
    { method: 'POST', body: JSON.stringify({ slotId }) },
    token,
  );
}

export async function cancelInterview(
  id: string,
  reason: string,
  token: string,
): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.cancel', {
      id,
      reason: reason || undefined,
    });
    return mapGasInterview(iv);
  }
  return api<Interview>(
    `/interviews/${id}/cancel`,
    { method: 'POST', body: JSON.stringify({ reason: reason || undefined }) },
    token,
  );
}

export async function completeInterview(id: string, token: string): Promise<Interview> {
  if (USE_GAS) {
    const iv = await call<Interview>('interviews.complete', { id });
    return mapGasInterview(iv);
  }
  return api<Interview>(`/interviews/${id}/complete`, { method: 'POST' }, token);
}
