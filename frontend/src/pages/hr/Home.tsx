import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getAnalyticsOverview } from '../../api/analytics';
import { listApplications } from '../../api/applications';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import StateBox from '../../components/StateBox';
import StatusBadge from '../../components/StatusBadge';
import { formatDate, formatErrorMessage } from '../../components/format';

export default function HrHome() {
  const { token, user } = useAuth();

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview', {}],
    queryFn: () => getAnalyticsOverview({}, token!),
    enabled: Boolean(token),
  });

  const appsQuery = useQuery({
    queryKey: ['hr-recent-applications'],
    queryFn: () => listApplications({ size: 6 }, token!),
    enabled: Boolean(token),
  });

  const overview = overviewQuery.data;
  const recent = appsQuery.data?.items ?? [];

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">HR Overview</h1>
          <p className="page-subtitle">Signed in as {user?.name}. Live hiring pipeline snapshot.</p>
        </div>
        <div className="row">
          <Link to="/hr/jobs" className="btn btn--secondary btn--sm">
            Manage Jobs
          </Link>
          <Link to="/hr/applications" className="btn btn--primary btn--sm">
            Review Applications
          </Link>
        </div>
      </div>

      {overviewQuery.isLoading && <StateBox kind="loading" title="Loading overview metrics..." />}
      {overviewQuery.isError && (
        <StateBox
          kind="error"
          title="Could not load overview"
          description={formatErrorMessage(overviewQuery.error)}
          actionLabel="Retry"
          onAction={() => overviewQuery.refetch()}
        />
      )}

      {overview && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-card__label">Total Applications</div>
            <div className="kpi-card__value">{overview.totalApplications}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Active Jobs</div>
            <div className="kpi-card__value">{overview.activeJobs}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Shortlisted</div>
            <div className="kpi-card__value">{overview.shortlisted}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Pending Interviews</div>
            <div className="kpi-card__value">{overview.pendingInterviews}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Completed Interviews</div>
            <div className="kpi-card__value">{overview.completedInterviews}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-card__label">Conversion Rate</div>
            <div className="kpi-card__value">{overview.conversionRate}%</div>
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="row-between">
          <h2>Recent Applications</h2>
          <Link to="/hr/applications">View all &rarr;</Link>
        </div>

        {appsQuery.isLoading && <StateBox kind="loading" title="Loading applications..." />}
        {appsQuery.isError && (
          <StateBox kind="error" title="Could not load recent applications" description={formatErrorMessage(appsQuery.error)} />
        )}
        {!appsQuery.isLoading && !appsQuery.isError && recent.length === 0 && (
          <StateBox kind="empty" title="No applications yet" />
        )}

        {recent.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Position</th>
                  <th>Applied</th>
                  <th>AI Score</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <strong>{app.candidate.name}</strong>
                      <div className="muted-note">{app.candidate.email}</div>
                    </td>
                    <td>{app.job.title}</td>
                    <td>{formatDate(app.createdAt)}</td>
                    <td>{app.matchScore !== undefined ? `${app.matchScore}%` : '—'}</td>
                    <td>
                      <StatusBadge value={app.status} />
                    </td>
                    <td>
                      <Link to={`/hr/applications/${app.id}`} className="btn btn--secondary btn--sm">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
