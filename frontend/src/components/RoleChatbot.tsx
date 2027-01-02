import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { askAssistant, getAssistantSuggestions, type AssistantMessage } from '../api/assistant';
import { useAuth } from '../auth/AuthContext';
import { formatErrorMessage } from './format';
import type { Role } from '../types/api';

interface UiMessage extends AssistantMessage {
  id: string;
  source?: 'GEMINI' | 'FALLBACK' | 'GUARDRAIL';
  guarded?: boolean;
}

type PanelSizePreset = 'normal' | 'wide' | 'full';

const ROLE_META: Record<
  Role,
  { title: string; subtitle: string; welcome: string; fallbackChips: string[] }
> = {
  HR: {
    title: 'HR & Admin Assistant',
    subtitle: 'Private · Org Recruitment Scope',
    welcome:
      'Hi! I can summarize hiring metrics, open jobs, applications, match scores (advisory only), interviews, workload, and feedback.',
    fallbackChips: [
      'Show hiring funnel summary',
      'Which interviews are upcoming?',
      'Show interviewer workload',
      'Summarize recent feedback',
    ],
  },
  INT: {
    title: 'Interviewer Assistant',
    subtitle: 'Private · Assigned Only',
    welcome:
      'Hi! I can only access your assigned candidates, your slots, your interviews, and your feedback — never unassigned candidates or HR analytics.',
    fallbackChips: [
      'Who are my assigned candidates?',
      'Which interviews need feedback?',
      'Show my upcoming open slots',
      'Give me prep tips for my next interview',
    ],
  },
  CAN: {
    title: 'Candidate Assistant',
    subtitle: 'Private · Your Data Only',
    welcome:
      'Hi! I can help with open jobs, your application status, your scheduled interviews, reschedule rules, and prep tips. I never share scores, feedback, or other candidates.',
    fallbackChips: [
      'What is my application status?',
      'When is my next interview?',
      'What are the reschedule rules?',
      'What open jobs can I apply to?',
    ],
  },
};

/** Safe JSX inline formatter: turns **bold** into <strong> and removes stray asterisks. */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const boldRegex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = boldRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index).replace(/\*+/g, ''));
    }
    nodes.push(<strong key={key++}>{match[1].replace(/\*+/g, '')}</strong>);
    lastIndex = boldRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex).replace(/\*+/g, ''));
  }
  return nodes;
}

/** Converts Gemini plain/markdown output into clean paragraphs & bullet lists with zero raw stars. */
function renderFormattedReply(raw: string): ReactNode {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let listItems: ReactNode[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    if (listType === 'ol') {
      blocks.push(
        <ol key={`ol-${blockKey++}`} className="chatbot-list">
          {listItems}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="chatbot-list">
          {listItems}
        </ul>,
      );
    }
    listItems = [];
    listType = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^(?:[-•*]|\u2022)\s+(.*)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);

    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(<li key={`li-${blockKey++}`}>{renderInline(bulletMatch[1])}</li>);
      continue;
    }

    if (orderedMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(<li key={`li-${blockKey++}`}>{renderInline(orderedMatch[1])}</li>);
      continue;
    }

    flushList();
    const cleaned = line.replace(/^#{1,6}\s+/, '');
    blocks.push(
      <p key={`p-${blockKey++}`} className="chatbot-para">
        {renderInline(cleaned)}
      </p>,
    );
  }

  flushList();
  return blocks.length > 0 ? blocks : raw.replace(/\*+/g, '');
}

const SIZE_PRESETS: Record<PanelSizePreset, { width: number; height: number; label: string }> = {
  normal: { width: 410, height: 560, label: 'Expand' },
  wide: { width: 620, height: 680, label: 'Max' },
  full: { width: 0, height: 0, label: 'Reset' },
};

export default function RoleChatbot() {
  const { user, token, isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [preset, setPreset] = useState<PanelSizePreset>('normal');
  const [customSize, setCustomSize] = useState<{ width: number; height: number } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; width: number; height: number } | null>(
    null,
  );
  const panelRef = useRef<HTMLElement | null>(null);

  const role = user?.role;
  const meta = role ? ROLE_META[role] : null;

  useEffect(() => {
    if (!user || !meta) {
      setMessages([]);
      setSuggestions([]);
      setOpen(false);
      return;
    }
    setMessages([
      {
        id: `welcome-${user.id}`,
        role: 'assistant',
        content: meta.welcome,
      },
    ]);
    setSuggestions(meta.fallbackChips);
    setError('');
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!open || !token || !user) return;
    getAssistantSuggestions(token)
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setSuggestions(list);
      })
      .catch(() => {
        // Keep defaults.
      });
  }, [open, token, user?.id]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, sending]);

  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      setOpen(true);
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      if (detail?.prompt && detail.prompt.trim()) {
        setInput(detail.prompt.trim());
      }
    };
    window.addEventListener('hf-open-chatbot', onOpenRequest);
    return () => window.removeEventListener('hf-open-chatbot', onOpenRequest);
  }, []);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = dragRef.current.startX - e.clientX;
      const dy = dragRef.current.startY - e.clientY;
      const nextWidth = Math.max(320, Math.min(window.innerWidth - 36, dragRef.current.width + dx));
      const nextHeight = Math.max(
        380,
        Math.min(window.innerHeight - 100, dragRef.current.height + dy),
      );
      setCustomSize({ width: nextWidth, height: nextHeight });
    };
    const onUp = () => {
      dragRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  if (!isAuthenticated || !user || !token || !meta) return null;

  const startResize = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPreset('normal');
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      width: rect.width,
      height: rect.height,
    };
    document.body.style.cursor = 'nwse-resize';
    document.body.style.userSelect = 'none';
  };

  const cyclePreset = () => {
    setCustomSize(null);
    setPreset((prev) => (prev === 'normal' ? 'wide' : prev === 'wide' ? 'full' : 'normal'));
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    setError('');
    setInput('');
    const historyPayload: AssistantMessage[] = messages
      .filter((m) => !m.id.startsWith('welcome-'))
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }]);
    setSending(true);

    try {
      const res = await askAssistant(text, historyPayload, token);
      if (Array.isArray(res.suggestions) && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          source: res.source,
          guarded: res.guarded,
        },
      ]);
    } catch (err) {
      const apiErr = err as { status?: number; code?: string } | null;
      if (apiErr?.status === 404 || apiErr?.code === 'UNKNOWN_ACTION') {
        setError('The AI assistant is not enabled on this backend yet.');
      } else {
        setError(formatErrorMessage(err, 'Could not reach the assistant. Please try again.'));
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const resetChat = () => {
    setError('');
    setMessages([
      {
        id: `welcome-${user.id}-${Date.now()}`,
        role: 'assistant',
        content: meta.welcome,
      },
    ]);
  };

  const panelStyle = customSize
    ? { width: `${customSize.width}px`, height: `${customSize.height}px` }
    : preset === 'full'
      ? undefined
      : {
          width: `min(${SIZE_PRESETS[preset].width}px, calc(100vw - 2rem))`,
          height: `min(${SIZE_PRESETS[preset].height}px, calc(100vh - 6.5rem))`,
        };

  return (
    <div className="chatbot-anchor">
      {open && (
        <section
          ref={panelRef}
          className={`chatbot-panel${preset === 'full' && !customSize ? ' is-full' : ''}`}
          style={panelStyle}
          aria-label={meta.title}
        >
          <div
            className="chatbot-resize-handle"
            title="Drag to resize"
            onMouseDown={startResize}
            aria-hidden="true"
          />

          <header className="chatbot-header">
            <div>
              <div className="chatbot-header__title">{meta.title}</div>
              <div className="chatbot-header__sub">{meta.subtitle}</div>
            </div>
            <div className="row" style={{ gap: '0.35rem' }}>
              <button
                type="button"
                className="chatbot-icon-btn"
                title="Resize assistant window"
                onClick={cyclePreset}
              >
                {customSize ? 'Reset' : SIZE_PRESETS[preset].label}
              </button>
              <button
                type="button"
                className="chatbot-icon-btn"
                title="Clear chat"
                onClick={resetChat}
              >
                Clear
              </button>
              <button
                type="button"
                className="chatbot-icon-btn"
                title="Close assistant"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
          </header>

          <div className="chatbot-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`chatbot-bubble chatbot-bubble--${msg.role}${msg.guarded ? ' is-guarded' : ''}`}
              >
                <div className="chatbot-bubble__text">
                  {msg.role === 'assistant' ? renderFormattedReply(msg.content) : msg.content}
                </div>
                {msg.source === 'GUARDRAIL' && (
                  <span className="chatbot-tag chatbot-tag--guard">
                    Protected by role guardrails
                  </span>
                )}
                {msg.source === 'FALLBACK' && (
                  <span className="chatbot-tag">Live snapshot fallback</span>
                )}
              </div>
            ))}
            {sending && (
              <div className="chatbot-bubble chatbot-bubble--assistant">
                <div className="chatbot-bubble__text muted-note">Thinking...</div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && <div className="chatbot-error">{error}</div>}

          {suggestions.length > 0 && (
            <div className="chatbot-chips">
              {suggestions.slice(0, 4).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="chatbot-chip"
                  disabled={sending}
                  onClick={() => void sendMessage(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          <form className="chatbot-input-row" onSubmit={handleSubmit}>
            <input
              type="text"
              className="input chatbot-input"
              placeholder="Ask something for your role..."
              value={input}
              maxLength={1000}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
            />
            <button
              type="submit"
              className="btn btn--primary btn--sm"
              disabled={!input.trim() || sending}
            >
              Send
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="chatbot-fab"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
      >
        <span className="chatbot-fab__dot" aria-hidden="true" />
        <span>
          {open
            ? 'Close AI'
            : `${user.role === 'HR' ? 'HR' : user.role === 'INT' ? 'Interviewer' : 'Candidate'} AI`}
        </span>
      </button>
    </div>
  );
}
