import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { listApplications, listMyApplications } from '../api/applications';
import { listInterviewers, listInterviews } from '../api/interviews';
import { listJobs } from '../api/jobs';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime } from './format';

interface SearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  to: string;
}

export default function GlobalSearch() {
  const { user, token, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const role = user?.role;
  const trimmed = debounced.trim().toLowerCase();
  const shouldFetch = open || query.trim().length > 0;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const jobsQuery = useQuery({
    queryKey: ['global-search-jobs', role ?? 'PUB'],
    queryFn: () => listJobs({ size: 50 }, token ?? undefined),
    enabled: shouldFetch && (!isAuthenticated || role === 'HR' || role === 'CAN'),
    staleTime: 30_000,
  });

  const appsQuery = useQuery({
    queryKey: ['global-search-apps', role],
    queryFn: () =>
      role === 'CAN'
        ? listMyApplications(token!, 0, 50)
        : listApplications({ size: 50 }, token!),
    enabled: shouldFetch && Boolean(token && role),
    staleTime: 30_000,
  });

  const interviewsQuery = useQuery({
    queryKey: ['global-search-interviews', role],
    queryFn: () => listInterviews(token!, { size: 50 }),
    enabled: shouldFetch && Boolean(token && role),
    staleTime: 30_000,
    retry: false,
  });

  const interviewersQuery = useQuery({
    queryKey: ['global-search-interviewers'],
    queryFn: () => listInterviewers(token!, 0, 50),
    enabled: shouldFetch && Boolean(token && role === 'HR'),
    staleTime: 30_000,
  });

  const results = useMemo<SearchResult[]>(() => {
    const out: SearchResult[] = [];
    const matches = (...fields: Array<string | undefined | null>) => {
      if (!trimmed) return true;
      return fields.some((f) => f && f.toLowerCase().includes(trimmed));
    };

    if (!isAuthenticated || role === 'HR' || role === 'CAN') {
      for (const job of jobsQuery.data?.items ?? []) {
        if (role !== 'HR' && job.status !== 'OPEN') continue;
        if (matches(job.title, job.department, job.type, job.status, ...(job.requiredSkills ?? []))) {
          out.push({
            id: `job-${job.id}`,
            category: 'Job',
            title: job.title,
            subtitle: `${job.department} · ${job.type.replace('_', ' ')} · ${job.status}`,
            to: role === 'HR' ? '/hr/jobs' : `/jobs/${job.id}`,
          });
        }
      }
    }

    if (role === 'HR') {
      for (const app of appsQuery.data?.items ?? []) {
        if (matches(app.candidate.name, app.candidate.email, app.job.title, app.status)) {
          out.push({
            id: `app-${app.id}`,
            category: 'Application',
            title: `${app.candidate.name} — ${app.job.title}`,
            subtitle: `${app.candidate.email} · ${app.status.replace(/_/g, ' ')}`,
            to: `/hr/applications/${app.id}`,
          });
        }
      }

      for (const intv of interviewersQuery.data?.items ?? []) {
        if (matches(intv.name, intv.email, intv.designation, ...(intv.expertise ?? []))) {
          out.push({
            id: `intv-${intv.id}`,
            category: 'Interviewer',
            title: intv.name,
            subtitle: `${intv.designation || 'Interviewer'} · ${intv.email}`,
            to: '/hr/interviewers',
          });
        }
      }

      for (const iv of interviewsQuery.data?.items ?? []) {
        if (matches(iv.candidate.name, iv.interviewer.name, iv.jobTitle, iv.status, `round ${iv.roundNo}`)) {
          out.push({
            id: `iv-${iv.id}`,
            category: 'Interview',
            title: `${iv.candidate.name} · ${iv.jobTitle} (R${iv.roundNo})`,
            subtitle: `${iv.interviewer.name} · ${formatDateTime(iv.startAt)} · ${iv.status}`,
            to: `/hr/applications/${iv.applicationId}`,
          });
        }
      }
    } else if (role === 'INT') {
      for (const app of appsQuery.data?.items ?? []) {
        if (matches(app.candidate.name, app.candidate.email, app.job.title, app.status)) {
          out.push({
            id: `cand-${app.id}`,
            category: 'Candidate',
            title: `${app.candidate.name} — ${app.job.title}`,
            subtitle: `${app.candidate.email} · ${app.status.replace(/_/g, ' ')}`,
            to: '/interviewer/candidates',
          });
        }
      }

      for (const iv of interviewsQuery.data?.items ?? []) {
        if (matches(iv.candidate.name, iv.jobTitle, iv.status, `round ${iv.roundNo}`)) {
          out.push({
            id: `iv-${iv.id}`,
            category: 'Interview',
            title: `${iv.candidate.name} · ${iv.jobTitle} (R${iv.roundNo})`,
            subtitle: `${formatDateTime(iv.startAt)} · ${iv.status}`,
            to: `/interviewer/interviews/${iv.id}`,
          });
        }
      }
    } else if (role === 'CAN') {
      for (const app of appsQuery.data?.items ?? []) {
        if (matches(app.job.title, app.status)) {
          out.push({
            id: `myapp-${app.id}`,
            category: 'My Application',
            title: app.job.title,
            subtitle: `Status: ${app.status.replace(/_/g, ' ')}`,
            to: `/candidate/applications/${app.id}`,
          });
        }
      }

      for (const iv of interviewsQuery.data?.items ?? []) {
        if (matches(iv.jobTitle, iv.interviewer.name, iv.status, `round ${iv.roundNo}`)) {
          out.push({
            id: `myiv-${iv.id}`,
            category: 'Interview',
            title: `${iv.jobTitle} · Round ${iv.roundNo}`,
            subtitle: `${iv.interviewer.name} · ${formatDateTime(iv.startAt)} · ${iv.status}`,
            to: '/candidate/interviews',
          });
        }
      }
    }

    return out.slice(0, trimmed ? 12 : 8);
  }, [
    isAuthenticated,
    role,
    trimmed,
    jobsQuery.data,
    appsQuery.data,
    interviewsQuery.data,
    interviewersQuery.data,
  ]);

  const loading =
    shouldFetch &&
    (jobsQuery.isFetching ||
      appsQuery.isFetching ||
      interviewsQuery.isFetching ||
      interviewersQuery.isFetching);

  const placeholder =
    role === 'HR'
      ? 'Search candidates, jobs, interviews, interviewers...'
      : role === 'INT'
        ? 'Search your assigned candidates or interviews...'
        : role === 'CAN'
          ? 'Search jobs, your applications, or interviews...'
          : 'Search open jobs at NoQs...';

  const selectResult = (item: SearchResult) => {
    setOpen(false);
    setQuery('');
    navigate(item.to);
  };

  const openAssistant = () => {
    setOpen(false);
    window.dispatchEvent(
      new CustomEvent('hf-open-chatbot', {
        detail: { prompt: query.trim() },
      }),
    );
  };

  return (
    <div className="top-search" ref={wrapRef}>
      <div className="top-search__box">
        <svg
          className="top-search__icon"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          className="top-search__input"
          value={query}
          placeholder={placeholder}
          aria-label="Global search"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
        />
        {query ? (
          <button
            type="button"
            className="top-search__clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        ) : (
          <kbd className="top-search__kbd" aria-hidden="true">
            Ctrl K
          </kbd>
        )}
        {isAuthenticated && (
          <button
            type="button"
            className="top-search__ai-btn"
            onClick={openAssistant}
            title="Ask the AI assistant"
          >
            ✦ Ask AI
          </button>
        )}
      </div>

      {open && (
        <div className="top-search__dropdown" role="listbox" aria-label="Search results">
          <div className="top-search__meta">
            <span>
              {trimmed
                ? `Results for "${debounced.trim()}"`
                : role === 'HR'
                  ? 'Quick access · Org-wide'
                  : role === 'INT'
                    ? 'Quick access · Assigned only'
                    : role === 'CAN'
                      ? 'Quick access · Your portal'
                      : 'Open roles'}
            </span>
            {loading && <span>Searching...</span>}
          </div>

          {results.length === 0 ? (
            <div className="top-search__empty">
              {loading ? 'Loading records...' : 'No matching results found.'}
            </div>
          ) : (
            <div className="top-search__list">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="top-search__item"
                  onClick={() => selectResult(item)}
                >
                  <div className="top-search__item-main">
                    <span className="top-search__item-title">{item.title}</span>
                    <span className="top-search__item-sub">{item.subtitle}</span>
                  </div>
                  <span className="top-search__badge">{item.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
