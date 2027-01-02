import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignInterviewer,
  downloadResume,
  getAnalysis,
  getApplication,
  rerunAnalysis,
  updateApplicationStatus,
} from '../../api/applications';
import { listInterviewers } from '../../api/interviews';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import GlassModal from '../../components/GlassModal';
import StateBox from '../../components/StateBox';
import StatusBadge from '../../components/StatusBadge';
import { formatDateTime, formatErrorMessage } from '../../components/format';
import type { ApplicationStatus } from '../../types/api';

export default function HrCandidateDetail() {
  const { id = '' } = useParams();
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const [interviewerId, setInterviewerId] = useState('');
  const [roundNo, setRoundNo] = useState(1);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [confirmReject, setConfirmReject] = useState(false);
  const [downloadingResume, setDownloadingResume] = useState(false);

  const appQuery = useQuery({
    queryKey: ['hr-application', id],
    queryFn: () => getApplication(id, token!),
    enabled: Boolean(token && id),
  });

  const analysisQuery = useQuery({
    queryKey: ['hr-analysis', id],
    queryFn: () => getAnalysis(id, token!),
    enabled: Boolean(token && id),
    retry: false,
    refetchInterval: (query) => {
      const state = query.state.data?.state;
      return state === 'PENDING' || state === 'RUNNING' ? 3000 : false;
    },
  });

  const interviewersQuery = useQuery({
    queryKey: ['hr-interviewers'],
    queryFn: () => listInterviewers(token!),
    enabled: Boolean(token),
  });

  const statusMutation = useMutation({
    mutationFn: (status: ApplicationStatus) =>
      updateApplicationStatus(id, status, appQuery.data!.version, token!),
    onSuccess: (updated) => {
      setActionError('');
      setActionMessage(`Application status updated to ${updated.status.replace(/_/g, ' ')}.`);
      queryClient.invalidateQueries({ queryKey: ['hr-application', id] });
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] });
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: () => assignInterviewer(id, interviewerId, roundNo, token!),
    onSuccess: () => {
      setActionError('');
      setActionMessage('Interviewer assigned successfully.');
      queryClient.invalidateQueries({ queryKey: ['hr-application', id] });
      queryClient.invalidateQueries({ queryKey: ['hr-applications'] });
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const rerunMutation = useMutation({
    mutationFn: () => rerunAnalysis(id, token!),
    onSuccess: () => {
      setActionMessage('AI screening refreshed.');
      queryClient.invalidateQueries({ queryKey: ['hr-analysis', id] });
    },
    onError: (err) => setActionError(formatErrorMessage(err)),
  });

  const app = appQuery.data;
  const analysis = analysisQuery.data;
  const activeInterviewers = (interviewersQuery.data?.items ?? []).filter((i) => i.status === 'ACTIVE');

  const handleAssign = (e: FormEvent) => {
    e.preventDefault();
    setActionError('');
    setActionMessage('');
    if (!interviewerId) {
      setActionError('Please choose an interviewer.');
      return;
    }
    assignMutation.mutate();
  };

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <Link to="/hr/applications">&larr; Back to Applications</Link>
          <h1 className="page-title">{app?.candidate.name ?? 'Candidate Detail'}</h1>
          {app && (
            <p className="page-subtitle">
              {app.job.title} &middot; {app.candidate.email}
            </p>
          )}
        </div>
        {app && <StatusBadge value={app.status} />}
      </div>

      {actionError && <div className="alert alert--error">{actionError}</div>}
      {actionMessage && <div className="alert alert--success">{actionMessage}</div>}

      {appQuery.isLoading && <StateBox kind="loading" title="Loading candidate details..." />}
      {appQuery.isError && (
        <StateBox kind="error" title="Could not load application" description={formatErrorMessage(appQuery.error)} />
      )}

      {app && (
        <div className="two-col">
          <div className="stack">
            <div className="card stack">
              <h2>Candidate Profile &amp; Resume</h2>
              <div className="meta-list">
                <div className="meta-item">
                  <span className="meta-item__label">Applied On</span>
                  <span className="meta-item__value">{formatDateTime(app.createdAt)}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-item__label">Phone</span>
                  <span className="meta-item__value">{app.phone || '—'}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-item__label">Resume File</span>
                  <span className="meta-item__value">{app.resumeFileName ?? 'Uploaded'}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-item__label">Assigned Interviewer</span>
                  <span className="meta-item__value">
                    {app.assignedInterviewer
                      ? `${app.assignedInterviewer.name} (Round ${app.assignedInterviewer.roundNo})`
                      : 'Not assigned'}
                  </span>
                </div>
              </div>

              <div className="row">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={downloadingResume}
                  onClick={() => {
                    setActionError('');
                    setDownloadingResume(true);
                    downloadResume(app.id, token!, app.resumeFileName ?? 'resume.pdf')
                      .catch((err) => setActionError(formatErrorMessage(err)))
                      .finally(() => setDownloadingResume(false));
                  }}
                >
                  {downloadingResume ? 'Downloading...' : 'Download Resume'}
                </button>
                {app.linkedinUrl && (
                  <a href={app.linkedinUrl} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                    LinkedIn
                  </a>
                )}
                {app.portfolioUrl && (
                  <a href={app.portfolioUrl} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                    GitHub / Portfolio
                  </a>
                )}
              </div>

              {app.additionalInfo && (
                <div>
                  <strong>Candidate Notes</strong>
                  <p className="page-subtitle">{app.additionalInfo}</p>
                </div>
              )}

              <div className="row">
                {['APPLIED', 'UNDER_REVIEW', 'INTERVIEW_COMPLETED'].includes(app.status) && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate('SHORTLISTED')}
                  >
                    Shortlist
                  </button>
                )}
                {app.status === 'INTERVIEW_COMPLETED' && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate('SELECTED')}
                  >
                    Mark Selected
                  </button>
                )}
                {app.status === 'REJECTED' && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate('UNDER_REVIEW')}
                  >
                    Reopen (Under Review)
                  </button>
                )}
                {['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_COMPLETED'].includes(app.status) && (
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    disabled={statusMutation.isPending}
                    onClick={() => setConfirmReject(true)}
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>

            <form className="card stack" onSubmit={handleAssign}>
              <h2>Assign Interviewer</h2>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="assign-int">Interviewer</label>
                  <select
                    id="assign-int"
                    className="select"
                    value={interviewerId}
                    onChange={(e) => setInterviewerId(e.target.value)}
                  >
                    <option value="">Select interviewer...</option>
                    {activeInterviewers.map((int) => (
                      <option key={int.id} value={int.id}>
                        {int.name} ({int.designation})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="assign-round">Round No.</label>
                  <input
                    id="assign-round"
                    type="number"
                    min={1}
                    className="input"
                    value={roundNo}
                    onChange={(e) => setRoundNo(Number(e.target.value) || 1)}
                  />
                </div>
              </div>
              <div className="row">
                <button type="submit" className="btn btn--primary btn--sm" disabled={assignMutation.isPending}>
                  {assignMutation.isPending ? 'Assigning...' : 'Assign Interviewer'}
                </button>
              </div>
            </form>
          </div>

          <div className="card stack">
            <div className="row-between">
              <div>
                <h2>AI Resume Screening</h2>
                <p className="muted-note">Advisory only — HR retains all final hiring decisions.</p>
              </div>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={rerunMutation.isPending}
                onClick={() => rerunMutation.mutate()}
              >
                {rerunMutation.isPending ? 'Running...' : 'Re-run AI'}
              </button>
            </div>

            {analysisQuery.isLoading && <StateBox kind="loading" title="Loading AI analysis..." />}
            {analysisQuery.isError && (
              <StateBox
                kind="empty"
                title={
                  (analysisQuery.error as { status?: number; code?: string } | null)?.status === 404 ||
                  (analysisQuery.error as { status?: number; code?: string } | null)?.code === 'UNKNOWN_ACTION'
                    ? 'AI analysis unavailable'
                    : 'AI analysis not ready'
                }
                description={
                  (analysisQuery.error as { status?: number; code?: string } | null)?.status === 404 ||
                  (analysisQuery.error as { status?: number; code?: string } | null)?.code === 'UNKNOWN_ACTION'
                    ? 'This backend does not have resume screening enabled yet.'
                    : 'Click Re-run AI to evaluate.'
                }
              />
            )}

            {analysis && (analysis.state === 'PENDING' || analysis.state === 'RUNNING') && (
              <StateBox
                kind="loading"
                title={`AI screening is ${analysis.state.toLowerCase()}...`}
                description="Extracting resume details and matching against job requirements."
              />
            )}

            {analysis && analysis.state === 'FAILED' && (
              <StateBox
                kind="error"
                title="AI screening failed"
                description={analysis.error || 'Click Re-run AI to try again.'}
              />
            )}

            {analysis && analysis.state === 'DONE' && (
              <div className="stack">
                <div className="row-between">
                  <div className="kpi-card" style={{ flex: 1 }}>
                    <div className="kpi-card__label">Skill Match Score</div>
                    <div className="kpi-card__value">{analysis.matchScore ?? 0}%</div>
                  </div>
                  <div className="kpi-card" style={{ flex: 1 }}>
                    <div className="kpi-card__label">AI Recommendation</div>
                    <div style={{ marginTop: '0.35rem' }}>
                      <StatusBadge value={analysis.recommendation ?? 'REVIEW'} />
                    </div>
                  </div>
                </div>

                {analysis.summary && (
                  <div>
                    <strong>Summary</strong>
                    <p className="page-subtitle">{analysis.summary}</p>
                  </div>
                )}

                {analysis.experienceSummary && (
                  <div>
                    <strong>Experience</strong>
                    <p className="page-subtitle">{analysis.experienceSummary}</p>
                  </div>
                )}

                <div>
                  <strong>Matched Skills</strong>
                  <div className="skills-row" style={{ marginTop: '0.35rem' }}>
                    {(analysis.matchedSkills ?? []).length > 0 ? (
                      (analysis.matchedSkills ?? []).map((skill) => (
                        <span key={skill} className="badge badge--success">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="muted-note">None matched</span>
                    )}
                  </div>
                </div>

                <div>
                  <strong>Missing Skills</strong>
                  <div className="skills-row" style={{ marginTop: '0.35rem' }}>
                    {(analysis.missingSkills ?? []).length > 0 ? (
                      (analysis.missingSkills ?? []).map((skill) => (
                        <span key={skill} className="badge badge--warning">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="badge badge--success">All required skills present</span>
                    )}
                  </div>
                </div>

                {(analysis.projects ?? []).length > 0 && (
                  <div>
                    <strong>Extracted Projects</strong>
                    <ul>
                      {(analysis.projects ?? []).map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <GlassModal
        open={confirmReject}
        title="Reject Candidate Application?"
        description={
          app
            ? `Are you sure you want to reject ${app.candidate.name} for ${app.job.title}?`
            : ''
        }
        tone="danger"
        confirmLabel="Yes, Reject"
        cancelLabel="Go Back"
        busy={statusMutation.isPending}
        onCancel={() => setConfirmReject(false)}
        onConfirm={() => {
          statusMutation.mutate('REJECTED', {
            onSettled: () => setConfirmReject(false),
          });
        }}
      />
    </AppShell>
  );
}
