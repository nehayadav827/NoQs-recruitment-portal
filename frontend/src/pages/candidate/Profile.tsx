import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext';
import AppShell from '../../components/AppShell';
import { formatErrorMessage, isValidPhone, sanitizePhoneInput } from '../../components/format';

export default function CandidateProfile() {
  const { user, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.profile?.phone ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.profile?.linkedinUrl ?? '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.profile?.portfolioUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name ?? '');
    setPhone(user.profile?.phone ?? '');
    setLinkedinUrl(user.profile?.linkedinUrl ?? '');
    setPortfolioUrl(user.profile?.portfolioUrl ?? '');
  }, [user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (phone.trim() && !isValidPhone(phone)) {
      setError('Enter a valid 10-digit phone number (or include country code like +91).');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        linkedinUrl: linkedinUrl.trim(),
        portfolioUrl: portfolioUrl.trim(),
      });
      setMessage('Profile updated.');
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell showSidebar>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-subtitle">Keep your contact and portfolio links up to date.</p>
        </div>
      </div>

      <form className="card stack" onSubmit={handleSubmit}>
        {error && <div className="alert alert--error">{error}</div>}
        {message && <div className="alert alert--success">{message}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="prof-name">Full Name</label>
            <input
              id="prof-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Email</label>
            <input className="input" value={user?.email ?? ''} disabled />
          </div>
          <div className="field">
            <label htmlFor="prof-phone">Phone</label>
            <input
              id="prof-phone"
              type="tel"
              maxLength={16}
              className="input"
              value={phone}
              onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
              placeholder="9876543210"
            />
          </div>
          <div className="field">
            <label htmlFor="prof-linkedin">LinkedIn URL</label>
            <input
              id="prof-linkedin"
              type="url"
              className="input"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
            />
          </div>
          <div className="field form-grid__full">
            <label htmlFor="prof-portfolio">GitHub / Portfolio URL</label>
            <input
              id="prof-portfolio"
              type="url"
              className="input"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
            />
          </div>
        </div>

        <div className="row">
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </AppShell>
  );
}
