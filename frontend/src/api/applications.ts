import { api, apiBlob, USE_GAS } from './client';
import { call, fileToBase64 } from './gasClient';
import type {
  Application,
  ApplicationAnalysis,
  ApplicationStatus,
  AssignmentResponse,
  PageResponse,
  SubmitApplicationData,
} from '../types/api';

interface GasApplicationDto {
  id: string;
  jobId: string;
  jobTitle: string;
  status: ApplicationStatus;
  phone?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  additionalInfo?: string;
  createdAt: string;
  updatedAt?: string;
  candidate?: { id: string; name: string; email: string };
  internalNotes?: string;
  aiScore?: number | null;
  resumeFileName?: string;
  resumeStored?: boolean;
}

function mapGasApplication(dto: GasApplicationDto): Application {
  return {
    id: dto.id,
    job: { id: dto.jobId, title: dto.jobTitle },
    candidate: dto.candidate ?? { id: '', name: 'You', email: '' },
    phone: dto.phone,
    linkedinUrl: dto.linkedinUrl,
    portfolioUrl: dto.portfolioUrl,
    additionalInfo: dto.additionalInfo,
    resumeFileName: dto.resumeFileName ?? (dto.resumeStored ? 'Uploaded Resume' : undefined),
    status: dto.status,
    version: 0,
    createdAt: dto.createdAt,
    matchScore: dto.aiScore ?? undefined,
    internalNotes: dto.internalNotes,
  };
}

function mapGasApplicationPage(page: PageResponse<GasApplicationDto>): PageResponse<Application> {
  return {
    items: page.items.map(mapGasApplication),
    page: page.page,
    size: page.size,
    total: page.total,
  };
}

export async function submitApplication(
  data: SubmitApplicationData,
  resume: File,
  token: string,
): Promise<Application> {
  if (USE_GAS) {
    const base64 = await fileToBase64(resume);
    const created = await call<GasApplicationDto>('applications.create', {
      jobId: data.jobId,
      phone: data.phone,
      linkedinUrl: data.linkedinUrl,
      portfolioUrl: data.portfolioUrl,
      additionalInfo: data.additionalInfo,
      resume: {
        fileName: resume.name,
        mimeType: resume.type || 'application/octet-stream',
        base64,
      },
    });
    return mapGasApplication({ ...created, resumeFileName: resume.name });
  }

  const form = new FormData();
  form.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  form.append('resume', resume);
  return api<Application>('/applications', { method: 'POST', body: form }, token);
}

export async function listMyApplications(
  token: string,
  page = 0,
  size = 20,
): Promise<PageResponse<Application>> {
  if (USE_GAS) {
    const res = await call<PageResponse<GasApplicationDto>>('applications.my', { page, size });
    return mapGasApplicationPage(res);
  }
  return api<PageResponse<Application>>(`/applications/my?page=${page}&size=${size}`, {}, token);
}

export interface ApplicationFilter {
  q?: string;
  jobId?: string;
  status?: ApplicationStatus | '';
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

export async function listApplications(
  filter: ApplicationFilter,
  token: string,
): Promise<PageResponse<Application>> {
  if (USE_GAS) {
    const res = await call<PageResponse<GasApplicationDto>>('applications.list', {
      q: filter.q?.trim() || undefined,
      jobId: filter.jobId || undefined,
      status: filter.status || undefined,
      from: filter.from || undefined,
      to: filter.to || undefined,
      page: filter.page ?? 0,
      size: filter.size ?? 20,
    });
    return mapGasApplicationPage(res);
  }

  const params = new URLSearchParams();
  if (filter.q?.trim()) params.set('q', filter.q.trim());
  if (filter.jobId) params.set('jobId', filter.jobId);
  if (filter.status) params.set('status', filter.status);
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.page !== undefined) params.set('page', String(filter.page));
  if (filter.size !== undefined) params.set('size', String(filter.size));
  const qs = params.toString();
  return api<PageResponse<Application>>(`/applications${qs ? `?${qs}` : ''}`, {}, token);
}

export async function getApplication(id: string, token: string): Promise<Application> {
  if (USE_GAS) {
    const dto = await call<GasApplicationDto>('applications.get', { id });
    return mapGasApplication(dto);
  }
  return api<Application>(`/applications/${id}`, {}, token);
}

export async function withdrawApplication(id: string, token: string): Promise<Application> {
  if (USE_GAS) {
    const dto = await call<GasApplicationDto>('applications.withdraw', { id });
    return mapGasApplication(dto);
  }
  return api<Application>(`/applications/${id}/withdraw`, { method: 'POST' }, token);
}

export async function updateApplicationStatus(
  id: string,
  status: ApplicationStatus,
  version: number,
  token: string,
): Promise<Application> {
  if (USE_GAS) {
    const dto = await call<GasApplicationDto>('applications.updateStatus', { id, status });
    return mapGasApplication(dto);
  }
  return api<Application>(
    `/applications/${id}/status`,
    { method: 'PATCH', body: JSON.stringify({ status, version }) },
    token,
  );
}

export function getAnalysis(id: string, token: string): Promise<ApplicationAnalysis> {
  if (USE_GAS) {
    return call<ApplicationAnalysis>('analysis.get', { applicationId: id, id });
  }
  return api<ApplicationAnalysis>(`/applications/${id}/analysis`, {}, token);
}

export function rerunAnalysis(id: string, token: string): Promise<{ state: string }> {
  if (USE_GAS) {
    return call<{ state: string }>('analysis.run', { applicationId: id, id });
  }
  return api<{ state: string }>(`/applications/${id}/analysis`, { method: 'POST' }, token);
}

export function assignInterviewer(
  applicationId: string,
  interviewerId: string,
  roundNo: number,
  token: string,
): Promise<AssignmentResponse> {
  if (USE_GAS) {
    return call<AssignmentResponse>('assignments.create', {
      applicationId,
      interviewerId,
      roundNo,
    });
  }
  return api<AssignmentResponse>(
    `/applications/${applicationId}/assignments`,
    { method: 'POST', body: JSON.stringify({ interviewerId, roundNo }) },
    token,
  );
}

export async function removeAssignment(assignmentId: string, token: string): Promise<void> {
  if (USE_GAS) {
    await call('assignments.delete', { id: assignmentId });
    return;
  }
  return api<void>(`/assignments/${assignmentId}`, { method: 'DELETE' }, token);
}

export async function downloadResume(
  applicationId: string,
  token: string,
  fallbackName = 'resume.pdf',
): Promise<void> {
  if (USE_GAS) {
    const res = await call<{ fileName?: string; mimeType?: string; base64?: string; url?: string }>(
      'resumes.download',
      { applicationId, id: applicationId },
    );
    if (res.url) {
      window.open(res.url, '_blank', 'noreferrer');
      return;
    }
    if (res.base64) {
      const binary = atob(res.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: res.mimeType || 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.fileName ?? fallbackName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    throw { status: 404, code: 'NOT_FOUND', message: 'Resume download is not available yet.' };
  }

  const { blob, fileName } = await apiBlob(`/applications/${applicationId}/resume`, token);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
