import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { submitApplication } from '../../api/applications';
import { getJob } from '../../api/jobs';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import StateBox from '../../components/StateBox';
import { formatErrorMessage, isValidPhone, sanitizePhoneInput } from '../../components/format';

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|docx)$/i;

export default function Apply() {
  const { jobId = '' } = useParams();
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const { data: job, isLoading, isError, error } = useQuery({
    queryKey: ['job', jobId],
    queryFn: () => getJob(jobId, token ?? undefined),
    enabled: Boolean(jobId),
  });

  const [phone, setPhone] = useState(user?.profile?.phone ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.profile?.linkedinUrl ?? '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.profile?.portfolioUrl ?? '');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [resume, setResume] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (user?.profile?.phone && !phone) setPhone(user.profile.phone);
    if (user?.profile?.linkedinUrl && !linkedinUrl) setLinkedinUrl(user.profile.linkedinUrl);
    if (user?.profile?.portfolioUrl && !portfolioUrl) setPortfolioUrl(user.profile.portfolioUrl);
  }, [user]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormError('');
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setResume(null);
      return;
    }
    if (!ALLOWED_EXT.test(file.name)) {
      setFormError('Please upload a PDF or DOCX file.');
      setResume(null);
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setFormError('Resume file must be 5 MB or smaller.');
      setResume(null);
      return;
    }
    setResume(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isValidPhone(phone)) {
      setFormError('Enter a valid 10-digit phone number (or include country code like +91).');
      return;
    }
    if (!resume) {
      setFormError('Please attach your resume (PDF or DOCX, max 5 MB).');
      return;
    }
    if (!consent) {
      setFormError('Please confirm consent to AI-assisted resume screening.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitApplication(
        {
          jobId,
          phone: phone.trim(),
          linkedinUrl: linkedinUrl.trim() || undefined,
          portfolioUrl: portfolioUrl.trim() || undefined,
          additionalInfo: additionalInfo.trim() || undefined,
        },
        resume,
        token!,
      );
      navigate(`/candidate/applications/${created.id}`, { replace: true });
    } catch (err) {
      setFormError(formatErrorMessage(err, 'Could not submit application'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <Link to={`/jobs/${jobId}`}>&larr; Back to job</Link>
          <h1 className="page-title">Apply for {job?.title ?? 'Role'}</h1>
        </div>
      </div>

      {isLoading && <StateBox kind="loading" title="Loading job details..." />}

      {isError && (
        <StateBox kind="error" title="Could not load role" description={formatErrorMessage(error)} />
      )}

      {!isLoading && !isError && job && (
        <form className="card stack" onSubmit={handleSubmit}>
          {formError && (
            <div className="alert alert--error" role="alert">
              {formError}
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <label>Full Name</label>
              <input className="input" value={user?.name ?? ''} disabled />
            </div>

            <div className="field">
              <label>Email</label>
              <input className="input" value={user?.email ?? ''} disabled />
            </div>

            <div className="field">
              <label htmlFor="apply-phone">Phone Number *</label>
              <input
                id="apply-phone"
                type="tel"
                maxLength={16}
                className="input"
                value={phone}
                onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                placeholder="9876543210"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="apply-resume">Resume (PDF or DOCX, max 5 MB) *</label>
              <input
                id="apply-resume"
                type="file"
                className="input"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleFileChange}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="apply-linkedin">LinkedIn URL</label>
              <input
                id="apply-linkedin"
                type="url"
                className="input"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
              />
            </div>

            <div className="field">
              <label htmlFor="apply-portfolio">GitHub / Portfolio URL</label>
              <input
                id="apply-portfolio"
                type="url"
                className="input"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </div>

            <div className="field form-grid__full">
              <label htmlFor="apply-notes">Additional Notes</label>
              <textarea
                id="apply-notes"
                className="textarea"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="Share relevant projects, availability, or links..."
              />
            </div>
          </div>

          <label className="checkbox-row">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I consent to AI-assisted resume screening (final decisions remain with HR).</span>
          </label>

          <div className="row">
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
            <Link to={`/jobs/${jobId}`} className="btn btn--secondary">
              Cancel
            </Link>
          </div>
        </form>
      )}
    </AppShell>
  );
}
