import { api, USE_GAS } from './client';
import { listApplications } from './applications';
import { listInterviews } from './interviews';
import { listJobs } from './jobs';
import type {
  AnalyticsBucket,
  AnalyticsFilter,
  InterviewAnalyticsResponse,
  OverviewResponse,
} from '../types/api';

function buildFilterParams(filter: AnalyticsFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.from) params.set('from', filter.from);
  if (filter.to) params.set('to', filter.to);
  if (filter.jobId) params.set('jobId', filter.jobId);
  if (filter.type) params.set('type', filter.type);
  if (filter.status) params.set('status', filter.status);
  return params;
}

async function loadGasSnapshot(filter: AnalyticsFilter, token: string) {
  const [jobsPage, appsPage, ivsPage] = await Promise.all([
    listJobs({ size: 100 }, token),
    listApplications({ size: 100, jobId: filter.jobId, status: filter.status, from: filter.from, to: filter.to }, token),
    listInterviews(token, { size: 100 }),
  ]);
  const allowedJobIds = new Set(
    jobsPage.items
      .filter((j) => (!filter.type || j.type === filter.type) && (!filter.jobId || j.id === filter.jobId))
      .map((j) => j.id),
  );
  const apps = filter.type || filter.jobId ? appsPage.items.filter((a) => allowedJobIds.has(a.job.id)) : appsPage.items;
  const appIds = new Set(apps.map((a) => a.id));
  const interviews = filter.type || filter.jobId || filter.status ? ivsPage.items.filter((i) => appIds.has(i.applicationId)) : ivsPage.items;
  return { jobs: jobsPage.items, apps, interviews };
}

export async function getAnalyticsOverview(
  filter: AnalyticsFilter,
  token: string,
): Promise<OverviewResponse> {
  if (USE_GAS) {
    const { jobs, apps, interviews } = await loadGasSnapshot(filter, token);
    const totalApplications = apps.length;
    const activeJobs = jobs.filter((j) => j.status === 'OPEN').length;
    const shortlisted = apps.filter((a) =>
      ['SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'SELECTED'].includes(a.status),
    ).length;
    const rejected = apps.filter((a) => a.status === 'REJECTED').length;
    const selected = apps.filter((a) => a.status === 'SELECTED').length;
    const pendingInterviews = interviews.filter((i) => i.status === 'SCHEDULED').length;
    const completedInterviews = interviews.filter((i) => i.status === 'COMPLETED').length;
    const conversionRate = totalApplications ? Number(((shortlisted / totalApplications) * 100).toFixed(1)) : 0;
    return {
      totalApplications,
      activeJobs,
      shortlisted,
      rejected,
      pendingInterviews,
      completedInterviews,
      selected,
      conversionRate,
    };
  }
  const qs = buildFilterParams(filter).toString();
  return api<OverviewResponse>(`/analytics/overview${qs ? `?${qs}` : ''}`, {}, token);
}

export async function getApplicationAnalytics(
  filter: AnalyticsFilter,
  groupBy: 'day' | 'job' | 'status',
  token: string,
): Promise<AnalyticsBucket[]> {
  if (USE_GAS) {
    const { apps } = await loadGasSnapshot(filter, token);
    const counts = new Map<string, number>();
    for (const app of apps) {
      let key: string = app.status;
      if (groupBy === 'job') key = app.job.title;
      else if (groupBy === 'day') key = app.createdAt.slice(0, 10);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([key, count]) => ({ key, count }));
  }
  const params = buildFilterParams(filter);
  params.set('groupBy', groupBy);
  return api<AnalyticsBucket[]>(`/analytics/applications?${params.toString()}`, {}, token);
}

export async function getInterviewAnalytics(
  filter: AnalyticsFilter,
  token: string,
): Promise<InterviewAnalyticsResponse> {
  if (USE_GAS) {
    const { interviews } = await loadGasSnapshot(filter, token);
    const workloadMap = new Map<string, { interviewerId: string; name: string; count: number }>();
    for (const iv of interviews) {
      const existing = workloadMap.get(iv.interviewer.id) ?? {
        interviewerId: iv.interviewer.id,
        name: iv.interviewer.name,
        count: 0,
      };
      existing.count += 1;
      workloadMap.set(iv.interviewer.id, existing);
    }
    return {
      completed: interviews.filter((i) => i.status === 'COMPLETED').length,
      pending: interviews.filter((i) => i.status === 'SCHEDULED').length,
      cancelled: interviews.filter((i) => i.status === 'CANCELLED').length,
      workload: Array.from(workloadMap.values()),
    };
  }
  const qs = buildFilterParams(filter).toString();
  return api<InterviewAnalyticsResponse>(`/analytics/interviews${qs ? `?${qs}` : ''}`, {}, token);
}
