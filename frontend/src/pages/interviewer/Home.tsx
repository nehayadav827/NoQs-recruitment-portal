import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listInterviews } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import StateBox from '../../components/StateBox';
import StatusBadge from '../../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../../components/format';

export default function InterviewerHome() {
  const { token, user } = useAuth();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['interviewer-interviews'],
    queryFn: () => listInterviews(token!, { size: 50 }),
    enabled: Boolean(token),
  });

  const items = data?.items ?? [];
  const scheduled = items.filter((i) => i.status === 'SCHEDULED');
  const completed = items.filter((i) => i.status === 'COMPLETED');

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">Interviewer Dashboard</h1>
          <p className="page-subtitle">Welcome, {user?.name}. Manage availability, rounds, and feedback.</p>
        </div>
        <Link to="/interviewer/availability" className="btn btn--primary btn--sm">
          + Add Availability Slots
        </Link>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-card__label">Upcoming Scheduled</div>
          <div className="kpi-card__value">{scheduled.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-card__label">Completed Rounds</div>
          <div className="kpi-card__value">{completed.length}</div>
        </div>
      </div>

      {isLoading && <StateBox kind="loading" title="Loading your interviews..." />}
      {isError && (
        <StateBox
          kind="error"
          title="Could not load interviews"
          description={formatErrorMessage(error)}
          actionLabel="Retry"
          onAction={() => refetch()}
        />
      )}

      {!isLoading && !isError && items.length === 0 && (
        <StateBox
          kind="empty"
          title="No interviews assigned yet"
          description="Open slots in My Availability so shortlisted candidates can book with you."
        />
      )}

      {items.length > 0 && (
        <div className="card stack">
          <h2>Your Interviews</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Position</th>
                  <th>Time</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((iv) => (
                  <tr key={iv.id}>
                    <td>
                      <strong>{iv.candidate.name}</strong>
                      <div className="muted-note">Round {iv.roundNo}</div>
                    </td>
                    <td>{iv.jobTitle}</td>
                    <td>{formatDateTime(iv.startAt)}</td>
                    <td>
                      <StatusBadge value={iv.status} />
                    </td>
                    <td>
                      <Link to={`/interviewer/interviews/${iv.id}`} className="btn btn--primary btn--sm">
                        Open Workspace
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
