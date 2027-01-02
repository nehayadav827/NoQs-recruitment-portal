import { api, USE_GAS } from './client';
import { call } from './gasClient';
import type { Job, JobPayload, JobQuery, PageResponse } from '../types/api';

export function listJobs(query: JobQuery = {}, token?: string): Promise<PageResponse<Job>> {
  if (USE_GAS) {
    return call<PageResponse<Job>>('jobs.list', {
      q: query.title?.trim() || undefined,
      department: query.department?.trim() || undefined,
      type: query.type || undefined,
      status: query.status || undefined,
      page: query.page ?? 0,
      size: query.size ?? 20,
    });
  }

  const params = new URLSearchParams();
  if (query.title?.trim()) params.set('title', query.title.trim());
  if (query.department?.trim()) params.set('department', query.department.trim());
  if (query.type) params.set('type', query.type);
  if (query.status) params.set('status', query.status);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.size !== undefined) params.set('size', String(query.size));

  const qs = params.toString();
  return api<PageResponse<Job>>(`/jobs${qs ? `?${qs}` : ''}`, {}, token);
}

export function getJob(id: string, token?: string): Promise<Job> {
  if (USE_GAS) {
    return call<Job>('jobs.get', { id });
  }
  return api<Job>(`/jobs/${id}`, {}, token);
}

export function createJob(payload: JobPayload, token: string): Promise<Job> {
  if (USE_GAS) {
    return call<Job>('jobs.create', { ...payload });
  }
  return api<Job>('/jobs', { method: 'POST', body: JSON.stringify(payload) }, token);
}

export function updateJob(id: string, payload: JobPayload, token: string): Promise<Job> {
  if (USE_GAS) {
    return call<Job>('jobs.update', { id, ...payload });
  }
  return api<Job>(`/jobs/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, token);
}

export async function archiveJob(id: string, token: string): Promise<void> {
  if (USE_GAS) {
    await call('jobs.archive', { id });
    return;
  }
  return api<void>(`/jobs/${id}`, { method: 'DELETE' }, token);
}
