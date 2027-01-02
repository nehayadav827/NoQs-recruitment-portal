import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listApplications } from '../../api/applications';
import { listJobs } from '../../api/jobs';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import StateBox from '../../components/StateBox';
import StatusBadge from '../../components/StatusBadge';
import { formatDate, formatErrorMessage } from '../../components/format';
import type { ApplicationStatus } from '../../types/api';

const STATUS_OPTIONS: ApplicationStatus[] = [
  'APPLIED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'INTERVIEW_SCHEDULED',
  'INTERVIEW_COMPLETED',
  'SELECTED',
  'REJECTED',
  'WITHDRAWN',
];

export default function HrApplications() {
  const { token } = useAuth();
  const [search, setSearch] = useState('');
  const [jobId, setJobId] = useState('');
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'score_desc' | 'score_asc'>('score_desc');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const jobsQuery = useQuery({
    queryKey: ['hr-jobs-filter'],
    queryFn: () => listJobs({ size: 50 }, token ?? undefined),
    enabled: Boolean(token),
  });

  const appsQuery = useQuery({
    queryKey: ['hr-applications', { search, jobId, status }],
    queryFn: () => listApplications({ q: search, jobId, status, size: 50 }, token!),
    enabled: Boolean(token),
  });

  const sortedItems = useMemo(() => {
    const list = [...(appsQuery.data?.items ?? [])];
    if (sortBy === 'score_desc') {
      list.sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
    } else if (sortBy === 'score_asc') {
      list.sort((a, b) => (a.matchScore ?? 999) - (b.matchScore ?? 999));
    } else {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list;
  }, [appsQuery.data?.items, sortBy]);

  const compareItems = useMemo(
    () => sortedItems.filter((item) => compareIds.includes(item.id)),
    [sortedItems, compareIds],
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : prev.length < 3 ? [...prev, id] : prev,
    );
  };

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">Applications &amp; AI Screening</h1>
          <p className="page-subtitle">
            Filter candidates, sort by AI match score, compare applicants, and shortlist manually.
          </p>
        </div>
      </div>

      <div className="card filters-row">
        <input
          type="search"
          className="input"
          placeholder="Search candidate or job..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select className="select" value={jobId} onChange={(e) => setJobId(e.target.value)}>
          <option value="">All Jobs</option>
          {(jobsQuery.data?.items ?? []).map((job) => (
            <option key={job.id} value={job.id}>
              {job.title}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={status}
          onChange={(e) => setStatus(e.target.value as ApplicationStatus | '')}
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt.replace(/_/g, ' ')}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date_desc' | 'score_desc' | 'score_asc')}
        >
          <option value="score_desc">Sort: Highest AI Score</option>
          <option value="score_asc">Sort: Lowest AI Score</option>
          <option value="date_desc">Sort: Most Recent</option>
        </select>
      </div>

      {compareItems.length >= 2 && (
        <div className="card stack">
          <div className="row-between">
            <h3>Candidate Comparison ({compareItems.length} selected)</h3>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setCompareIds([])}>
              Clear Comparison
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Position</th>
                  <th>AI Match Score</th>
                  <th>Status</th>
                  <th>Assigned Interviewer</th>
                </tr>
              </thead>
              <tbody>
                {compareItems.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <strong>{app.candidate.name}</strong>
                    </td>
                    <td>{app.job.title}</td>
                    <td>{app.matchScore !== undefined ? `${app.matchScore}%` : 'Pending'}</td>
                    <td>
                      <StatusBadge value={app.status} />
                    </td>
                    <td>{app.assignedInterviewer?.name ?? 'Unassigned'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {appsQuery.isLoading && <StateBox kind="loading" title="Loading applications..." />}
      {appsQuery.isError && (
        <StateBox
          kind="error"
          title="Could not load applications"
          description={formatErrorMessage(appsQuery.error)}
          actionLabel="Retry"
          onAction={() => appsQuery.refetch()}
        />
      )}
      {!appsQuery.isLoading && !appsQuery.isError && sortedItems.length === 0 && (
        <StateBox kind="empty" title="No applications match these filters" />
      )}

      {sortedItems.length > 0 && (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Compare</th>
                <th>Candidate</th>
                <th>Position</th>
                <th>Applied</th>
                <th>AI Score</th>
                <th>Interviewer</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedItems.map((app) => (
                <tr key={app.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={compareIds.includes(app.id)}
                      onChange={() => toggleCompare(app.id)}
                      aria-label={`Compare ${app.candidate.name}`}
                    />
                  </td>
                  <td>
                    <strong>{app.candidate.name}</strong>
                    <div className="muted-note">{app.candidate.email}</div>
                  </td>
                  <td>{app.job.title}</td>
                  <td>{formatDate(app.createdAt)}</td>
                  <td>
                    <strong>{app.matchScore !== undefined ? `${app.matchScore}%` : '—'}</strong>
                  </td>
                  <td>{app.assignedInterviewer?.name ?? '—'}</td>
                  <td>
                    <StatusBadge value={app.status} />
                  </td>
                  <td>
                    <Link to={`/hr/applications/${app.id}`} className="btn btn--primary btn--sm">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
