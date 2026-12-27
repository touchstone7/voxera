import { useEffect, useState, type FormEvent } from 'react';
import {
  addTicketComment,
  cancelTicket,
  createTicket,
  getTicket,
  getTicketComments,
  getTickets,
  getActiveTicketCategories,
} from './api/ticketApi';
import type {
  TicketCommentResponse,
  TicketPriority as ApiTicketPriority,
  TicketResponse,
  TicketCategoryResponse,
} from './api/ticketTypes';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from './auth/useAuth';
import './employee.css';



type TicketStatus =
  | 'Open'
  | 'In Progress'
  | 'Pending'
  | 'Resolved'
  | 'Closed'
  | 'Cancelled';

type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';

type Ticket = {
  id: string;
  number: string;
  title: string;
  category: string;
  status: TicketStatus;
  priority: TicketPriority;
  created: string;
  description: string;
};

const STATUS_LABELS: Record<TicketResponse['status'], TicketStatus> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  PENDING: 'Pending',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
};

const PRIORITY_LABELS: Record<TicketResponse['priority'], TicketPriority> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

function mapTicketResponse(ticket: TicketResponse): Ticket {
  return {
    id: ticket.ticketId,
    number: ticket.ticketNumber,
    title: ticket.title,
    category: ticket.category,
    status: STATUS_LABELS[ticket.status],
    priority: PRIORITY_LABELS[ticket.priority],
    created: new Date(ticket.createdAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    description: ticket.description,
  };
}

const navigation = [
  { to: '/employee/dashboard', label: 'Overview', icon: '◫', end: true },
  { to: '/employee/tickets', label: 'My Tickets', icon: '▤', end: false },
  { to: '/employee/tickets/new', label: 'Create Ticket', icon: '+', end: true },
  { to: '/employee/notifications', label: 'Notifications', icon: '♧', end: true },
  { to: '/employee/profile', label: 'Profile & Settings', icon: '◎', end: true },
];

function EmployeeLayout({
  children,
  title,
  subtitle,
  demoMode = true,
}: {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  demoMode?: boolean;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const initials = user?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() ?? '';

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }
  return (
    <div className="employee-app">
      <aside className="employee-sidebar">
        <Link to="/employee/dashboard" className="employee-brand">
          <span className="employee-brand-mark">v.</span>
          <span>voxera<span className="employee-brand-dot">.</span></span>
        </Link>

        <div className="employee-workspace-label">WORKSPACE</div>
        <nav className="employee-nav" aria-label="Employee navigation">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `employee-nav-link${isActive ? ' active' : ''}`
              }
            >
              <span className="employee-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
              {item.to === '/employee/notifications' && (
                <span className="employee-nav-count">2</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="employee-sidebar-bottom">
          <div className="employee-help-card">
            <span className="employee-help-icon">✳</span>
            <strong>Need a hand?</strong>
            <p>Get help with your IT issue.</p>
            <Link to="/employee/tickets/new">Raise a ticket →</Link>
          </div>
          <div className="employee-user">
            <div className="employee-avatar">{initials}</div>
            <div className="employee-user-info">
              <strong>{user?.name}</strong>
              <span>{user?.role} ACCOUNT</span>
            </div>
            <button
              className="employee-logout"
              type="button"
              onClick={handleLogout}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="employee-main">
        <header className="employee-topbar">
          <div className="employee-breadcrumb">
            <span>Workspace</span><span>/</span><strong>{title}</strong>
          </div>
          <div className="employee-top-actions">
            {demoMode && (
              <span className="employee-demo-label"><span /> DEMO MODE</span>
            )}
            <Link
              to="/employee/notifications"
              className="employee-bell"
              aria-label="Notifications"
            >
              ♧<span />
            </Link>
            <div className="employee-avatar small">{initials}</div>
          </div>
        </header>

        <section className="employee-content">
          <div className="employee-page-heading">
            <div>
              <div className="employee-eyebrow">EMPLOYEE WORKSPACE</div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
            <Link className="employee-primary-button" to="/employee/tickets/new">
              <span>+</span> Create ticket
            </Link>
          </div>
          {children}
          <footer className="employee-footer">
            <span>© 2026 Voxera</span>
            <span>
              {demoMode
                ? 'Demo workspace · No backend connected'
                : 'Live ticket data · Connected to support system'}
            </span>
          </footer>
        </section>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`ticket-status status-${status.toLowerCase().replace(' ', '-')}`}>{status}</span>;
}

function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return <span className={`ticket-priority priority-${priority.toLowerCase()}`}><span />{priority}</span>;
}

function TicketTable({ tickets }: { tickets: Ticket[] }) {
  if (!tickets.length) {
    return (
      <div className="employee-empty-state">
        <span>▤</span>
        <h3>No tickets found</h3>
        <p>Try changing your filters or create a new support ticket.</p>
        <Link className="employee-primary-button" to="/employee/tickets/new">Create ticket</Link>
      </div>
    );
  }

  return (
    <div className="employee-table-wrap">
      <table className="employee-table">
        <thead>
          <tr>
            <th>Ticket</th><th>Status</th><th>Priority</th><th>Created</th><th />
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <td>
                <Link
                  className="ticket-title-link"
                  to={`/employee/tickets/${ticket.id}`}
                >
                  <strong>{ticket.title}</strong>
                  <span>{ticket.number} · {ticket.category}</span>
                </Link>
              </td>
              <td><StatusBadge status={ticket.status} /></td>
              <td><PriorityBadge priority={ticket.priority} /></td>
              <td className="ticket-date">{ticket.created}</td>
              <td>
                <Link
                  className="ticket-open-link"
                  to={`/employee/tickets/${ticket.id}`}
                  aria-label={`Open ${ticket.number}`}
                >
                  ↗
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


export function EmployeeDashboard() {
  const { accessToken, user } = useAuth();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isActive = true;

    async function loadTickets() {
      if (!accessToken) {
        setError('Your session is unavailable. Please sign in again.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const response = await getTickets(accessToken);

        if (isActive) {
          const sortedTickets = [...response].sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime(),
          );

          setTickets(sortedTickets.map(mapTicketResponse));
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load your tickets. Please try again.',
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    loadTickets();

    return () => {
      isActive = false;
    };
  }, [accessToken, reloadKey]);

  const active = tickets.filter(
    (ticket) =>
      ticket.status === 'Open' ||
      ticket.status === 'In Progress' ||
      ticket.status === 'Pending',
  ).length;

  const inProgress = tickets.filter(
    (ticket) => ticket.status === 'In Progress',
  ).length;

  const resolved = tickets.filter(
    (ticket) => ticket.status === 'Resolved',
  ).length;

  const firstName = user?.name.trim().split(/\s+/)[0] ?? 'there';

  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
    .format(new Date())
    .toUpperCase();

  return (
    <EmployeeLayout
      title="Overview"
      subtitle="Here's what's happening with your IT support today."
      demoMode={false}
    >
      <div className="employee-welcome">
        <div>
          <div className="employee-welcome-label">{today}</div>
          <h2>Good to see you, {firstName} <span>✳</span></h2>
          <p>Need something fixed? Your support workspace is ready.</p>
          <Link
            to="/employee/tickets/new"
            className="employee-welcome-button"
          >
            Get support <span>→</span>
          </Link>
        </div>
        <div className="employee-welcome-art" aria-hidden="true">
          <div className="welcome-orbit orbit-one" />
          <div className="welcome-orbit orbit-two" />
          <div className="welcome-orb">v<span>.</span></div>
          <div className="welcome-wave">
            {Array.from({ length: 21 }, (_, i) => (
              <i
                key={i}
                style={{
                  height: `${12 + Math.abs(Math.sin(i * 0.8)) * 37}px`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="employee-section-heading">
        <div>
          <h2>Your support at a glance</h2>
          <p>A quick overview of your requests.</p>
        </div>
        <Link to="/employee/tickets">View all tickets →</Link>
      </div>

      <div className="employee-stats-grid">
        <div className="employee-stat-card">
          <div className="employee-stat-top">
            <span className="stat-icon purple">▤</span>
            <span className="stat-trend">All time</span>
          </div>
          <span className="employee-stat-number">
            {loading ? '—' : tickets.length}
          </span>
          <span className="employee-stat-label">Total tickets</span>
        </div>

        <div className="employee-stat-card">
          <div className="employee-stat-top">
            <span className="stat-icon blue">◷</span>
            <span className="stat-caption">Needs attention</span>
          </div>
          <span className="employee-stat-number">
            {loading ? '—' : active}
          </span>
          <span className="employee-stat-label">Active tickets</span>
        </div>

        <div className="employee-stat-card">
          <div className="employee-stat-top">
            <span className="stat-icon amber">↻</span>
            <span className="stat-caption">Being handled</span>
          </div>
          <span className="employee-stat-number">
            {loading ? '—' : inProgress}
          </span>
          <span className="employee-stat-label">In progress</span>
        </div>

        <div className="employee-stat-card">
          <div className="employee-stat-top">
            <span className="stat-icon green">✓</span>
            <span className="stat-caption">Completed</span>
          </div>
          <span className="employee-stat-number">
            {loading ? '—' : resolved}
          </span>
          <span className="employee-stat-label">Resolved tickets</span>
        </div>
      </div>

      <div className="employee-section-heading recent-heading">
        <div>
          <h2>Recent tickets</h2>
          <p>Track your latest support requests.</p>
        </div>
        <Link to="/employee/tickets">See all →</Link>
      </div>

      {loading ? (
        <p role="status">Loading your recent tickets...</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      ) : tickets.length === 0 ? (
        <p>You haven't raised any tickets yet. Create a ticket when you need IT support.</p>
      ) : (
        <TicketTable tickets={tickets.slice(0, 3)} />
      )}

      <div className="employee-bottom-grid">
        <div className="employee-panel">
          <div className="employee-panel-heading">
            <h3>Quick actions</h3>
            <span>✳</span>
          </div>
          <Link
            to="/employee/tickets/new"
            className="employee-quick-action"
          >
            <span className="quick-icon">＋</span>
            <span>
              <strong>Raise a ticket</strong>
              <small>Tell us what's not working</small>
            </span>
            <b>→</b>
          </Link>
          <Link
            to="/employee/notifications"
            className="employee-quick-action"
          >
            <span className="quick-icon">♧</span>
            <span>
              <strong>View notifications</strong>
              <small>See updates on your requests</small>
            </span>
            <b>→</b>
          </Link>
        </div>

        <div className="employee-panel employee-assist-panel">
          <div className="employee-assist-symbol">✳</div>
          <div className="employee-assist-eyebrow">VOXERA ASSIST</div>
          <h3>Support starts with a conversation.</h3>
          <p>
            Voice support will help you describe an issue naturally.
            This experience is planned for a future milestone.
          </p>
          <span className="employee-coming-soon">COMING SOON</span>
        </div>
      </div>
    </EmployeeLayout>
  );
}


export function MyTicketsPage() {
  const { accessToken } = useAuth();

  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isActive = true;

    async function loadTickets() {
      if (!accessToken) {
        setTickets([]);
        setError('Your session is unavailable. Please sign in again.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      try {
        const response = await getTickets(accessToken);

        if (isActive) {
          setTickets(response.map(mapTicketResponse));
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load your tickets. Please try again.',
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void loadTickets();

    return () => {
      isActive = false;
    };
  }, [accessToken, reloadKey]);

  const filtered = tickets.filter((ticket) =>
    (status === 'All' || ticket.status === status) &&
    `${ticket.number} ${ticket.title} ${ticket.category}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <EmployeeLayout
      title="My Tickets"
      subtitle="View and track all your IT support requests."
      demoMode={false}
    >
      <div className="employee-filter-bar">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tickets..."
          aria-label="Search tickets"
        />

        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option>All</option>
          <option>Open</option>
          <option>In Progress</option>
          <option>Pending</option>
          <option>Resolved</option>
          <option>Closed</option>
          <option>Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="employee-empty-state" role="status">
          <h3>Loading your tickets...</h3>
          <p>Please wait while we retrieve your support requests.</p>
        </div>
      ) : error ? (
        <div className="employee-empty-state" role="alert">
          <h3>Unable to load tickets</h3>
          <p>{error}</p>
          <button
            className="employee-primary-button"
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      ) : (
        <TicketTable tickets={filtered} />
      )}
    </EmployeeLayout>
  );
}


export function CreateTicketPage() {
  const navigate = useNavigate();
  const { accessToken } = useAuth();

  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [categories, setCategories] = useState<TicketCategoryResponse[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      if (!accessToken) {
        setCategoryLoadError('Your session is unavailable. Please sign in again.');
        setCategoriesLoading(false);
        return;
      }

      try {
        const response = await getActiveTicketCategories(accessToken);

        if (active) {
          setCategories(response);
        }
      } catch (err) {
        if (active) {
          setCategoryLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load ticket categories.',
          );
        }
      } finally {
        if (active) {
          setCategoriesLoading(false);
        }
      }
    }

    loadCategories();

    return () => {
      active = false;
    };
  }, [accessToken]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!accessToken) {
      setMessage('Your session is unavailable. Please sign in again.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    const title = String(formData.get('title') ?? '').trim();
    const category = String(formData.get('category') ?? '');
    const priority = String(formData.get('priority') ?? '');
    const description = String(formData.get('description') ?? '').trim();

    if (!title || !description || !priority) {
      setMessage('Please complete all required fields.');
      return;
    }

    if (categoriesLoading || categories.length === 0) {
      setMessage('Ticket categories are unavailable. Please try again later.');
      return;
    }

    if (!category) {
      setMessage('Please select a category.');
      return;
    }

    setSubmitting(true);
    setMessage('');

    try {
      const createdTicket = await createTicket(
        {
          title,
          description,
          category,
          priority: priority as ApiTicketPriority,
        },
        accessToken,
      );

      navigate(`/employee/tickets/${createdTicket.ticketId}`);
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : 'Unable to create your ticket. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <EmployeeLayout
      title="Create a Ticket"
      subtitle="Describe your issue and we'll help you find the right support."
      demoMode={false}
    >
      <div className="employee-form-layout">
        <form
          className="employee-panel employee-ticket-form"
          onSubmit={submit}
        >
          <div className="employee-form-section-title">
            <span>01</span>
            <div>
              <h2>Tell us about the issue</h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <label htmlFor="ticket-title">Issue title *</label>
          <input
            id="ticket-title"
            name="title"
            placeholder="e.g. Unable to connect to VPN"
            required
            maxLength={120}
          />

          <label htmlFor="ticket-category">Category *</label>
          <select
            id="ticket-category"
            name="category"
            required
            defaultValue=""
            disabled={categoriesLoading || categories.length === 0}
          >
            <option value="" disabled>
              {categoriesLoading
                ? 'Loading categories...'
                : 'Select a category'}
            </option>

            {categories.map((category) => (
              <option key={category.categoryId} value={category.categoryId}>
                {category.name}
              </option>
            ))}
          </select>

          {categoryLoadError && (
            <p role="alert">{categoryLoadError}</p>
          )}

          <label htmlFor="ticket-priority">Priority *</label>
          <select
            id="ticket-priority"
            name="priority"
            defaultValue="MEDIUM"
            required
          >
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <label htmlFor="ticket-description">Description *</label>
          <textarea
            id="ticket-description"
            name="description"
            rows={6}
            placeholder="Describe what happened, what you expected, and any steps you've already tried..."
            required
            maxLength={3000}
          />

          <div className="employee-form-hint">
            Tip: Include any error messages and what you were doing when the issue occurred.
          </div>

          <div className="employee-form-actions">
            <button
              type="button"
              className="employee-secondary-button"
              onClick={() => navigate('/employee/tickets')}
              disabled={submitting}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="employee-primary-button"
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit ticket'}
              {!submitting && <span> →</span>}
            </button>
          </div>

          {message && (
            <p className="employee-form-message" role="alert">
              {message}
            </p>
          )}
        </form>

        <aside className="employee-panel employee-ticket-aside">
          <span className="employee-aside-icon">✳</span>
          <h3>What happens next?</h3>

          <ol>
            <li>
              <span>1</span>
              <div>
                <strong>We receive your request</strong>
                <p>Your issue is recorded with the details you provide.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Support reviews it</strong>
                <p>The support team assesses priority and next steps.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Track progress</strong>
                <p>Follow updates from your My Tickets page.</p>
              </div>
            </li>
          </ol>

          <p className="employee-demo-note">
            Your request will be submitted directly to the Voxera support system.
          </p>
        </aside>
      </div>
    </EmployeeLayout>
  );
}




export function TicketDetailsPage() {
  const { ticketId } = useParams();
  const { accessToken, user } = useAuth();

  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [comments, setComments] = useState<TicketCommentResponse[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState('');

  useEffect(() => {
    let isActive = true;

    async function loadTicket() {
      if (!accessToken) {
        setError('Your session is unavailable. Please sign in again.');
        setLoading(false);
        return;
      }

      if (!ticketId) {
        setError('A ticket ID was not provided.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      setTicket(null);

      try {
        const response = await getTicket(ticketId, accessToken);

        if (isActive) {
          setTicket(response);
        }
      } catch (err) {
        if (isActive) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load this ticket. Please try again.',
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    void loadTicket();

    return () => {
      isActive = false;
    };
  }, [ticketId, accessToken, reloadKey]);

  useEffect(() => {
    let isActive = true;

    async function loadComments() {
      if (!accessToken || !ticketId) {
        setCommentsLoading(false);
        return;
      }

      setCommentsLoading(true);
      setCommentsError('');
      setComments([]);

      try {
        const response = await getTicketComments(ticketId, accessToken);

        if (isActive) {
          setComments(response);
        }
      } catch (err) {
        if (isActive) {
          setCommentsError(
            err instanceof Error
              ? err.message
              : 'Unable to load comments.',
          );
        }
      } finally {
        if (isActive) {
          setCommentsLoading(false);
        }
      }
    }

    void loadComments();

    return () => {
      isActive = false;
    };
  }, [ticketId, accessToken]);

  const displayDate = (value: string) =>
    new Date(value).toLocaleString();

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const content = commentText.trim();

    if (!content || !accessToken || !ticketId || commentSubmitting) {
      return;
    }

    if (content.length > 5000) {
      setCommentsError('Comments cannot exceed 5,000 characters.');
      return;
    }

    setCommentSubmitting(true);
    setCommentsError('');

    try {
      const createdComment = await addTicketComment(
        ticketId,
        { content },
        accessToken,
      );

      setComments((current) => [...current, createdComment]);
      setCommentText('');
    } catch (err) {
      setCommentsError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your comment. Please try again.',
      );
    } finally {
      setCommentSubmitting(false);
    }
  }

  async function handleCancelTicket() {
    if (!accessToken || !ticketId || cancelSubmitting) {
      return;
    }

    const confirmed = window.confirm(
      'Are you sure you want to cancel this ticket? This action will change its status to CANCELLED.',
    );

    if (!confirmed) {
      return;
    }

    setCancelSubmitting(true);
    setCancelError('');

    try {
      const updatedTicket = await cancelTicket(ticketId, accessToken);
      setTicket(updatedTicket);
    } catch (err) {
      setCancelError(
        err instanceof Error
          ? err.message
          : 'Unable to cancel this ticket. Please try again.',
      );
    } finally {
      setCancelSubmitting(false);
    }
  }

  const canCancelTicket =
    ticket !== null &&
    user?.userId === ticket.createdBy &&
    ['OPEN', 'IN_PROGRESS', 'PENDING', 'RESOLVED'].includes(ticket.status);

  return (
    <EmployeeLayout
      title="Ticket Details"
      subtitle="Review the details and current status of your request."
      demoMode={false}
    >
      <Link className="employee-back-link" to="/employee/tickets">
        ← Back to My Tickets
      </Link>

      {loading ? (
        <div className="employee-empty-state" role="status">
          <h3>Loading ticket...</h3>
          <p>Please wait while we retrieve your ticket details.</p>
        </div>
      ) : error ? (
        <div className="employee-empty-state" role="alert">
          <h3>Unable to load ticket</h3>
          <p>{error}</p>
          <button
            type="button"
            className="employee-primary-button"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      ) : !ticket ? (
        <div className="employee-empty-state">
          <span>⌕</span>
          <h3>Ticket not found</h3>
          <p>We couldn't find the requested ticket.</p>
          <Link
            className="employee-primary-button"
            to="/employee/tickets"
          >
            Browse tickets
          </Link>
        </div>
      ) : (
        <div className="employee-detail-layout">
          <section className="employee-panel employee-ticket-detail">
            <div className="employee-detail-title-row">
              <div>
                <span className="employee-detail-id">
                  {ticket.ticketNumber}
                </span>
                <h2>{ticket.title}</h2>
              </div>
              <StatusBadge status={STATUS_LABELS[ticket.status]} />
            </div>

            <div className="employee-detail-meta">
              <span>
                Category <strong>{ticket.category}</strong>
              </span>
              <span>
                Priority
                <PriorityBadge
                  priority={PRIORITY_LABELS[ticket.priority]}
                />
              </span>
              <span>
                Created <strong>{displayDate(ticket.createdAt)}</strong>
              </span>
            </div>

            <div className="employee-detail-section">
              <h3>Description</h3>
              <p>{ticket.description}</p>
            </div>

            <div className="employee-detail-section">
              <h3>Activity</h3>

              <div className="employee-activity-item">
                <span className="activity-dot" />
                <div>
                  <strong>Ticket submitted</strong>
                  <p>Your support request was successfully recorded.</p>
                  <small>{displayDate(ticket.createdAt)}</small>
                </div>
              </div>

              {ticket.updatedAt !== ticket.createdAt && (
                <div className="employee-activity-item">
                  <span className="activity-dot violet" />
                  <div>
                    <strong>Ticket last updated</strong>
                    <p>The ticket information was updated.</p>
                    <small>{displayDate(ticket.updatedAt)}</small>
                  </div>
                </div>
              )}
            </div>

            <div className="employee-detail-section">
              <h3>Comments ({comments.length})</h3>

              {commentsLoading ? (
                <p role="status">Loading comments...</p>
              ) : commentsError && comments.length === 0 ? (
                <div role="alert">
                  <p>{commentsError}</p>
                  <button
                    type="button"
                    className="employee-secondary-button"
                    onClick={() => setReloadKey((current) => current + 1)}
                  >
                    Retry
                  </button>
                </div>
              ) : comments.length === 0 ? (
                <p>No comments yet. Add a comment to communicate with the support team.</p>
              ) : (
                <div className="employee-comments-list">
                  {comments.map((comment) => (
                    <div
                      className="employee-activity-item"
                      key={comment.commentId}
                    >
                      <span className="activity-dot violet" />
                      <div>
                        <strong>{comment.authorName}</strong>
                        <p>{comment.content}</p>
                        <small>{displayDate(comment.createdAt)}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {commentsError && comments.length > 0 && (
                <p role="alert">{commentsError}</p>
              )}

              <form onSubmit={handleAddComment}>
                <textarea
                  className="employee-comment-textarea"
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  placeholder="Write a comment..."
                  rows={3}
                  maxLength={5000}
                  disabled={commentSubmitting}
                  required
                />

                <div className="employee-comment-footer">
                  <small>{commentText.length}/5000</small>
                  <button
                    type="submit"
                    className="employee-primary-button"
                    disabled={!commentText.trim() || commentSubmitting}
                  >
                    {commentSubmitting ? 'Submitting...' : 'Add Comment'}
                  </button>
                </div>
              </form>
            </div>
          </section>

          <aside className="employee-panel employee-ticket-aside">
            <h3>Request information</h3>

            <div className="employee-info-line">
              <span>Ticket ID</span>
              <strong>{ticket.ticketNumber}</strong>
            </div>

            <div className="employee-info-line">
              <span>Requester ID</span>
              <strong>{ticket.createdBy}</strong>
            </div>

            <div className="employee-info-line">
              <span>Assigned team</span>
              <strong>{ticket.assignedTeam ?? 'Not assigned'}</strong>
            </div>

            <div className="employee-info-line">
              <span>Assigned agent</span>
              <strong>{ticket.assignedTo ?? 'Not assigned'}</strong>
            </div>

            <p className="employee-demo-note">
              Assignment information reflects the current backend ticket record.
            </p>

            {canCancelTicket && (
              <div className="employee-detail-section">
                <h3>Cancel request</h3>
                <p>
                  You can cancel this request while it is still eligible for
                  cancellation.
                </p>

                {cancelError && (
                  <p role="alert">{cancelError}</p>
                )}

                <button
                  type="button"
                  className="employee-cancel-button"
                  onClick={handleCancelTicket}
                  disabled={cancelSubmitting}
                >
                  {cancelSubmitting ? 'Cancelling...' : 'Cancel Ticket'}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </EmployeeLayout>
  );
}



export function NotificationsPage() {
  const [read, setRead] = useState<string[]>([]);
  const notifications = [
    { id: 'n1', icon: '↻', title: 'Your VPN issue is in progress', detail: 'VXR-1048 · A support agent is reviewing your request.', time: '2 hours ago' },
    { id: 'n2', icon: '✓', title: 'Ticket VXR-1019 was resolved', detail: 'Email configuration fixed · Marked as resolved.', time: 'Yesterday' },
    { id: 'n3', icon: '✳', title: 'Welcome to Voxera', detail: 'Use your workspace to create and track support tickets.', time: '3 days ago' },
  ];

  return (
    <EmployeeLayout title="Notifications" subtitle="Stay up to date with your support requests.">
      <div className="employee-notification-toolbar"><span>{notifications.length - read.length} unread notifications</span><button className="employee-secondary-button" onClick={() => setRead(notifications.map((item) => item.id))}>Mark all as read</button></div>
      <div className="employee-notification-list">
        {notifications.map((item) => (
          <article key={item.id} className={`employee-notification${read.includes(item.id) ? ' is-read' : ''}`}>
            <span className="employee-notification-icon">{item.icon}</span>
            <div className="employee-notification-body"><h3>{item.title}</h3><p>{item.detail}</p><span>{item.time}</span></div>
            {!read.includes(item.id) && <button className="employee-mark-read" onClick={() => setRead((current) => [...current, item.id])}>Mark read</button>}
          </article>
        ))}
      </div>
      <p className="employee-demo-note">Notifications are sample content. No live alerts are being received.</p>
    </EmployeeLayout>
  );
}

export function ProfilePage() {
  const [saved, setSaved] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(true);
  }

  return (
    <EmployeeLayout title="Profile & Settings" subtitle="Manage your personal details and workspace preferences.">
      <div className="employee-profile-card employee-panel"><div className="employee-profile-avatar">JD</div><div><h2>Jordan Davis</h2><p>jordan.davis@example.com</p><span>EMPLOYEE ACCOUNT</span></div><span className="employee-profile-status"><i /> Active demo profile</span></div>
      <form className="employee-panel employee-profile-form" onSubmit={submit}>
        <div className="employee-form-section-title"><span>01</span><div><h2>Personal information</h2><p>Update the profile details shown in your workspace.</p></div></div>
        <div className="employee-profile-fields"><div><label htmlFor="profile-name">Full name</label><input id="profile-name" defaultValue="Jordan Davis" required /></div><div><label htmlFor="profile-email">Work email</label><input id="profile-email" type="email" defaultValue="jordan.davis@example.com" required /></div><div><label htmlFor="profile-id">Employee ID</label><input id="profile-id" value="EMP-2026-0142" readOnly /></div><div><label htmlFor="profile-team">Department</label><input id="profile-team" defaultValue="Engineering" /></div></div>
        <div className="employee-form-section-title profile-preferences-title"><span>02</span><div><h2>Preferences</h2><p>Choose how you prefer to receive updates.</p></div></div>
        <label className="employee-preference"><input type="checkbox" defaultChecked /><span><strong>Email notifications</strong><small>Receive updates about ticket status changes.</small></span></label>
        <label className="employee-preference"><input type="checkbox" defaultChecked /><span><strong>Product announcements</strong><small>Hear about new features and improvements.</small></span></label>
        <div className="employee-form-actions"><button className="employee-primary-button" type="submit">Save changes <span>→</span></button></div>
        {saved && <p className="employee-form-message" role="status">Demo only: changes have not been saved to an account.</p>}
      </form>
      <p className="employee-demo-note">Profile values and preferences are for demonstration. No account data is being read or updated.</p>
    </EmployeeLayout>
  );
}
