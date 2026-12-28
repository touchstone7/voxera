import React, { useEffect, useMemo, useState } from 'react';
import {
    getTickets,
    getTicket,
    assignTicket,
    getTicketComments,
    addTicketComment,
    startTicket,
    markTicketPending,
    resolveTicket,
    closeTicket,
    getActiveTicketCategories,
} from './api/ticketApi';
import type {
    TicketResponse,
    TicketStatus as ApiTicketStatus,
    TicketCommentResponse,
    TicketCategoryResponse,
} from './api/ticketTypes';

import {
    getWorkspaceSettings,
    updateWorkspaceSettings,
    getAdminTicketCategories,
    createTicketCategory,
    renameTicketCategory,
    activateTicketCategory,
    deactivateTicketCategory,
    getAdminUsers,
    updateAdminUserStatus,
    updateAdminUserRole
} from './api/adminApi';

import type {
    UserManagementResponse,
    UserRole,
    UserStatus,
    WorkspaceSettingsResponse,
    AdminTicketCategoryResponse,
    AdminTicketPriority,
} from './api/adminTypes';

import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from './auth/useAuth';
import './agent.css';

const navigation = [
  { to: '/agent/tickets', label: 'All Tickets', icon: '▤', end: true },
  { to: '/agent/queue', label: 'Team Queue', icon: '◫', end: true },
  { to: '/agent/voice', label: 'Voice Support', icon: '⌁', end: false },
];

function AgentLayout({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle: string;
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
    <div className="agent-app">
      <aside className="agent-sidebar">
        <Link to="/agent/tickets" className="agent-brand">
          <span className="agent-brand-mark">v.</span>
          <span>voxera<span className="agent-brand-dot">.</span></span>
        </Link>

        <div className="agent-workspace-label">SUPPORT WORKSPACE</div>

        <nav className="agent-nav" aria-label="Agent navigation">
          <div className="agent-nav-section">WORKSPACE</div>
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `agent-nav-link${isActive ? ' active' : ''}`
              }
            >
              <span className="agent-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}

                  <div className="agent-nav-section agent-nav-section-spaced">
                      MANAGEMENT
                  </div>

                  <NavLink
                      to="/admin/users"
                      className={({ isActive }) =>
                          `agent-nav-link${isActive ? ' active' : ''}`
                      }
                  >
                      <span className="agent-nav-icon">♙</span>
                      <span>User Management</span>
                      <span className="agent-coming-soon">ADMIN</span>
                  </NavLink>

                  <NavLink
                      to="/admin/settings"
                      className={({ isActive }) =>
                          `agent-nav-link${isActive ? ' active' : ''}`
                      }
                  >
                      <span className="agent-nav-icon">⚙</span>
                      <span>Administration</span>
                      <span className="agent-coming-soon">ADMIN</span>
                  </NavLink>
              </nav>

        <div className="agent-sidebar-bottom">
          <div className="agent-status-card">
            <span className="agent-status-indicator" />
            <div>
              <strong>You're online</strong>
              <span>Available for tickets</span>
            </div>
            <span className="agent-status-menu">···</span>
          </div>

                  <div className="agent-user">
                      <div className="agent-avatar">{initials}</div>
                      <div className="agent-user-info">
                          <strong>{user?.name}</strong>
                          <span>{user?.role}</span>
                      </div>
                      <button
                          className="agent-user-menu"
                          type="button"
                          onClick={handleLogout}
                          aria-label="Sign out"
                      >
                          Sign out
                      </button>
                  </div>
        </div>
      </aside>

      <main className="agent-main">
        <header className="agent-topbar">
          <div className="agent-breadcrumb">
            <span>Support Workspace</span>
            <span>/</span>
            <strong>{title}</strong>
          </div>
          <div className="agent-top-actions">
                      <span className="agent-demo-label">
                          <span /> BACKEND CONNECTED
                      </span>
            <button className="agent-top-icon" type="button" aria-label="Notifications">♧</button>
            <div className="agent-avatar small">{initials}</div>
          </div>
        </header>

        <section className="agent-content">
          <div className="agent-page-heading">
            <div>
              <div className="agent-eyebrow">AGENT WORKSPACE</div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          {children}

          <footer className="agent-footer">
            <span>© 2026 Voxera</span>
            <span>Support workspace · Demo data · No backend connected</span>
          </footer>
        </section>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
    const label = status
        .toLowerCase()
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');

    return (
        <span className={`agent-ticket-status status-${status.toLowerCase().replace(/_/g, '-')}`}>
            <span />
            {label}
        </span>
    );
}

function PriorityBadge({ priority }: { priority: string }) {
    const label = priority === 'CRITICAL'
        ? 'Urgent'
        : priority.charAt(0) + priority.slice(1).toLowerCase();

    const cssPriority = priority === 'CRITICAL'
        ? 'urgent'
        : priority.toLowerCase();

    return (
        <span className={`agent-ticket-priority priority-${cssPriority}`}>
            <span />
            {label}
        </span>
    );
}

function formatTicketDate(value: string): string {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleDateString('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function formatUserId(userId: string | null): string {
    if (!userId) {
        return 'Unassigned';
    }

    return `User ${userId.slice(0, 8)}`;
}


function TicketUserId({ userId }: { userId: string | null }) {
    const [copied, setCopied] = useState(false);

    if (!userId) {
        return <span className="agent-unassigned">Unassigned</span>;
    }

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(userId);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };

    return (
        <span className="agent-user-id-display">
            <span title={userId}>
                User {userId.slice(0, 8)}...{userId.slice(-8)}
            </span>
            <button
                type="button"
                className="agent-user-id-copy"
                onClick={handleCopy}
                title="Copy full UUID"
                aria-label="Copy full user UUID"
            >
                {copied ? 'Copied' : 'Copy'}
            </button>
        </span>
    );
}


function isActiveTicket(status: ApiTicketStatus): boolean {
    return !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(status);
}

export function AllTicketsPage() {
    const { accessToken } = useAuth();

    const [tickets, setTickets] = useState<TicketResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('All statuses');
    const [priorityFilter, setPriorityFilter] = useState('All priorities');
    const [categoryFilter, setCategoryFilter] = useState('All categories');
    const [categories, setCategories] = useState<TicketCategoryResponse[]>([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState('');
    const [selectedTicket, setSelectedTicket] = useState<TicketResponse | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState('');
    const [detailReloadKey, setDetailReloadKey] = useState(0);
    const [comments, setComments] = useState<TicketCommentResponse[]>([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [commentsError, setCommentsError] = useState('');
    const [commentsReloadKey, setCommentsReloadKey] = useState(0);

    const [newComment, setNewComment] = useState('');
    const [commentSubmitting, setCommentSubmitting] = useState(false);
    const [commentSubmitError, setCommentSubmitError] = useState('');
    const [lifecycleAction, setLifecycleAction] = useState<string | null>(null);
    const [lifecycleError, setLifecycleError] = useState('');
    const selectedTicketId = selectedTicket?.ticketId;

    useEffect(() => {
        if (!selectedTicketId) {
            return;
        }
        const ticketId = selectedTicketId;

        let active = true;

        async function loadTicketDetails() {
            if (!accessToken) {
                setDetailError('Your session is unavailable. Please sign in again.');
                return;
            }

            setDetailLoading(true);
            setDetailError('');

            try {
                const response = await getTicket(ticketId, accessToken);

                if (active) {
                    setSelectedTicket(response);

                    setTickets((currentTickets) =>
                        currentTickets.map((ticket) =>
                            ticket.ticketId === response.ticketId
                                ? response
                                : ticket,
                        ),
                    );
                }
            } catch (err) {
                if (active) {
                    setDetailError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load the latest ticket details.',
                    );
                }
            } finally {
                if (active) {
                    setDetailLoading(false);
                }
            }
        }

        loadTicketDetails();

        return () => {
            active = false;
        };
    }, [selectedTicketId, accessToken, detailReloadKey]);

    useEffect(() => {
        if (!selectedTicketId) {
            return;
        }

        const ticketId = selectedTicketId;
        let active = true;

        async function loadComments() {
            if (!accessToken) {
                setCommentsError('Your session is unavailable. Please sign in again.');
                return;
            }

            setCommentsLoading(true);
            setCommentsError('');

            try {
                const response = await getTicketComments(ticketId, accessToken);

                if (active) {
                    setComments(response);
                }
            } catch (err) {
                if (active) {
                    setCommentsError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load ticket comments.',
                    );
                }
            } finally {
                if (active) {
                    setCommentsLoading(false);
                }
            }
        }

        loadComments();

        return () => {
            active = false;
        };
    }, [selectedTicketId, accessToken, commentsReloadKey]);

    useEffect(() => {
        let active = true;

        async function loadTickets() {
            if (!accessToken) {
                setError('Your session is unavailable. Please sign in again.');
                setLoading(false);
                return;
            }

            setLoading(true);
            setError('');

            try {
                const response = await getTickets(accessToken);

                if (active) {
                    setTickets(response);
                }
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load tickets. Please try again.',
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadTickets();

        return () => {
            active = false;
        };
    }, [accessToken, reloadKey]);

    useEffect(() => {
        let active = true;

        async function loadCategories() {
            if (!accessToken) {
                setCategoriesError('Your session is unavailable. Please sign in again.');
                setCategoriesLoading(false);
                return;
            }

            setCategoriesLoading(true);
            setCategoriesError('');
            setCategories([]);

            try {
                const response = await getActiveTicketCategories(accessToken);

                if (active) {
                    setCategories(response);
                }
            } catch (err) {
                if (active) {
                    setCategoriesError(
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

    const filteredTickets = useMemo(() => {
        const query = search.trim().toLowerCase();

        return tickets.filter((ticket) => {
            const matchesSearch =
                !query ||
                ticket.ticketNumber.toLowerCase().includes(query) ||
                ticket.title.toLowerCase().includes(query) ||
                ticket.ticketId.toLowerCase().includes(query) ||
                ticket.createdBy.toLowerCase().includes(query) ||
                (ticket.assignedTo ?? '').toLowerCase().includes(query);

            const matchesStatus =
                statusFilter === 'All statuses' || ticket.status === statusFilter;

            const matchesPriority =
                priorityFilter === 'All priorities' ||
                ticket.priority === priorityFilter;

            const matchesCategory =
                categoryFilter === 'All categories' ||
                ticket.categoryId === categoryFilter;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesPriority &&
                matchesCategory
            );
        });
    }, [tickets, search, statusFilter, priorityFilter, categoryFilter]);

    const unassigned = tickets.filter(
        (ticket) => !ticket.assignedTo && isActiveTicket(ticket.status),
    ).length;

    const inProgress = tickets.filter(
        (ticket) => ticket.status === 'IN_PROGRESS',
    ).length;

    const urgent = tickets.filter(
        (ticket) =>
            ticket.priority === 'CRITICAL' && isActiveTicket(ticket.status),
    ).length;

    function clearFilters() {
        setSearch('');
        setStatusFilter('All statuses');
        setPriorityFilter('All priorities');
        setCategoryFilter('All categories');
    }

    type LifecycleAction = 'start' | 'pending' | 'resolve' | 'close';

    const handleLifecycleAction = async (action: LifecycleAction) => {
        if (!selectedTicket || !accessToken || lifecycleAction) {
            return;
        }

        const ticketId = selectedTicket.ticketId;

        setLifecycleAction(action);
        setLifecycleError('');

        try {
            let updatedTicket: TicketResponse;

            switch (action) {
                case 'start':
                    updatedTicket = await startTicket(ticketId, accessToken);
                    break;

                case 'pending':
                    updatedTicket = await markTicketPending(ticketId, accessToken);
                    break;

                case 'resolve':
                    updatedTicket = await resolveTicket(ticketId, accessToken);
                    break;

                case 'close':
                    updatedTicket = await closeTicket(ticketId, accessToken);
                    break;
            }

            setTickets((currentTickets) =>
                currentTickets.map((ticket) =>
                    ticket.ticketId === updatedTicket.ticketId
                        ? updatedTicket
                        : ticket
                )
            );

            setSelectedTicket((currentTicket) =>
                currentTicket?.ticketId === updatedTicket.ticketId
                    ? updatedTicket
                    : currentTicket
            );
        } catch (err) {
            setLifecycleError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update the ticket status. Please try again.'
            );
        } finally {
            setLifecycleAction(null);
        }
    };

    async function handleAddComment() {
        const ticketId = selectedTicketId;
        const content = newComment.trim();

        if (!ticketId || !content || content.length > 5000 || commentSubmitting) {
            return;
        }

        if (!accessToken) {
            setCommentSubmitError('Your session is unavailable. Please sign in again.');
            return;
        }

        setCommentSubmitting(true);
        setCommentSubmitError('');

        try {
            const response = await addTicketComment(
                ticketId,
                { content },
                accessToken,
            );

            // Do not update another ticket's conversation if the user switched
            // tickets while this request was in progress.
            if (selectedTicketId === ticketId) {
                setComments((currentComments) => [...currentComments, response]);
                setNewComment('');
            }
        } catch (err) {
            if (selectedTicketId === ticketId) {
                setCommentSubmitError(
                    err instanceof Error
                        ? err.message
                        : 'Unable to submit your comment.',
                );
            }
        } finally {
            setCommentSubmitting(false);
        }
    }

    return (
        <AgentLayout
            title="All Tickets"
            subtitle="Monitor, prioritize and manage support requests across your organization."
        >
            <div className="agent-stats-grid">
                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon purple">▤</span>
                        <span className="agent-stat-caption">Across all statuses</span>
                    </div>
                    <span className="agent-stat-number">{tickets.length}</span>
                    <span className="agent-stat-label">Total tickets</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon amber">◷</span>
                        <span className="agent-stat-caption">Needs an owner</span>
                    </div>
                    <span className="agent-stat-number">{unassigned}</span>
                    <span className="agent-stat-label">Unassigned tickets</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon blue">↻</span>
                        <span className="agent-stat-caption">Currently being handled</span>
                    </div>
                    <span className="agent-stat-number">{inProgress}</span>
                    <span className="agent-stat-label">In progress</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon red">!</span>
                        <span className="agent-stat-caption">Requires attention</span>
                    </div>
                    <span className="agent-stat-number">{urgent}</span>
                    <span className="agent-stat-label">Critical tickets</span>
                </div>
            </div>

            <div className="agent-section-heading">
                <div>
                    <h2>Ticket overview</h2>
                    <p>Review and manage requests submitted by employees.</p>
                </div>
                <span className="agent-record-count">
                    {filteredTickets.length} records
                </span>
            </div>

            <div className="agent-ticket-panel">
                <div className="agent-filter-toolbar">
                    <div className="agent-search">
                        <span>⌕</span>
                        <input
                            type="search"
                            placeholder="Search tickets, requesters, agents..."
                            aria-label="Search tickets"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <kbd>⌘ K</kbd>
                    </div>

                    <div className="agent-filter-group">
                        <select
                            aria-label="Filter by status"
                            value={statusFilter}
                            onChange={(event) => setStatusFilter(event.target.value)}
                        >
                            <option>All statuses</option>
                            <option value="OPEN">Open</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="PENDING">Pending</option>
                            <option value="RESOLVED">Resolved</option>
                            <option value="CLOSED">Closed</option>
                            <option value="CANCELLED">Cancelled</option>
                        </select>

                        <select
                            aria-label="Filter by priority"
                            value={priorityFilter}
                            onChange={(event) => setPriorityFilter(event.target.value)}
                        >
                            <option>All priorities</option>
                            <option value="CRITICAL">Urgent</option>
                            <option value="HIGH">High</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="LOW">Low</option>
                        </select>

                        <select
                            aria-label="Filter by category"
                            value={categoryFilter}
                            onChange={(event) => setCategoryFilter(event.target.value)}
                            disabled={categoriesLoading}
                        >
                            <option value="All categories">All categories</option>

                            {categories.map((category) => (
                                <option key={category.categoryId} value={category.categoryId}>
                                    {category.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    {categoriesError && (
                        <p role="alert">{categoriesError}</p>
                    )}
                </div>

                <div className="agent-table-wrap">
                    <table className="agent-table">
                        <thead>
                            <tr>
                                <th>Ticket</th>
                                <th>Requester</th>
                                <th>Priority</th>
                                <th>Status</th>
                                <th>Assigned to</th>
                                <th>Created</th>
                                <th />
                            </tr>
                        </thead>

                        <tbody>
                            {filteredTickets.map((ticket) => (
                                <tr
                                    key={ticket.ticketId}
                                    className={
                                        selectedTicket?.ticketId === ticket.ticketId
                                            ? 'selected'
                                            : ''
                                    }
                                >
                                    <td>
                                        <button
                                            className="agent-ticket-title"
                                            type="button"
                                            onClick={() => setSelectedTicket(ticket)}
                                        >
                                            <strong>{ticket.title}</strong>
                                            <span>
                                                {ticket.ticketNumber} · {ticket.category}
                                            </span>
                                        </button>
                                    </td>

                                    <td>
                                        <div className="agent-requester">
                                            <span className="agent-requester-avatar">ID</span>
                                            <TicketUserId userId={ticket.createdBy} />
                                        </div>
                                    </td>

                                    <td>
                                        <PriorityBadge priority={ticket.priority} />
                                    </td>

                                    <td>
                                        <StatusBadge status={ticket.status} />
                                    </td>

                                    <td>
                                        {ticket.assignedTo ? (
                                            <span className="agent-assignee">
                                                <TicketUserId userId={ticket.assignedTo} />
                                            </span>
                                        ) : (
                                            <span className="agent-unassigned">Unassigned</span>
                                        )}
                                    </td>

                                    <td className="agent-date">
                                        {formatTicketDate(ticket.createdAt)}
                                    </td>

                                    <td>
                                        <button
                                            className="agent-row-action"
                                            type="button"
                                            aria-label={`View ${ticket.ticketNumber}`}
                                            onClick={() => setSelectedTicket(ticket)}
                                        >
                                            ↗
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {loading && (
                        <div className="agent-empty-state">
                            <h3>Loading tickets...</h3>
                            <p>Retrieving tickets from Voxera.</p>
                        </div>
                    )}

                    {!loading && error && (
                        <div className="agent-empty-state">
                            <h3>Unable to load tickets</h3>
                            <p>{error}</p>
                            <button
                                type="button"
                                onClick={() => setReloadKey((current) => current + 1)}
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {!loading && !error && filteredTickets.length === 0 && (
                        <div className="agent-empty-state">
                            <span>⌕</span>
                            <h3>
                                {tickets.length === 0
                                    ? 'No tickets yet'
                                    : 'No matching tickets'}
                            </h3>
                            <p>
                                {tickets.length === 0
                                    ? 'Tickets created in Voxera will appear here.'
                                    : 'Try adjusting your search or filters.'}
                            </p>
                            {tickets.length > 0 && (
                                <button type="button" onClick={clearFilters}>
                                    Clear filters
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div className="agent-table-footer">
                    <span>
                        Showing <strong>{filteredTickets.length}</strong> of{' '}
                        <strong>{tickets.length}</strong> tickets
                    </span>
                    <span>
                        {loading ? 'Loading...' : error ? 'Unable to refresh' : 'Live backend data'}
                    </span>
                </div>
            </div>

            {selectedTicket && (
                <div
                    className="agent-detail-backdrop"
                    onClick={() => setSelectedTicket(null)}
                >
                    <section
                        className="agent-detail-panel"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="agent-detail-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="agent-detail-header">
                            <div>
                                <span className="agent-detail-id">
                                    {selectedTicket.ticketNumber}
                                </span>
                                <h2 id="agent-detail-title">{selectedTicket.title}</h2>
                            </div>

                            <button
                                type="button"
                                className="agent-detail-close"
                                aria-label="Close ticket details"
                                onClick={() => setSelectedTicket(null)}
                            >
                                ×
                            </button>
                        </div>

                        <div className="agent-detail-badges">
                            <StatusBadge status={selectedTicket.status} />
                            <PriorityBadge priority={selectedTicket.priority} />
                        </div>
                        {detailLoading && (
                            <p role="status">
                                Refreshing ticket details from the backend...
                            </p>
                        )}

                        {detailError && (
                            <div role="alert">
                                <p>{detailError}</p>
                                <button
                                    type="button"
                                    onClick={() => setDetailReloadKey((key) => key + 1)}
                                >
                                    Retry
                                </button>
                            </div>
                        )}

                        <div className="agent-detail-section">
                            <h3>Description</h3>
                            <p>{selectedTicket.description}</p>
                        </div>

                        <div className="agent-detail-grid">
                            <div>
                                <span>Requester</span>
                                <strong>
                                    <TicketUserId userId={selectedTicket.createdBy} />
                                </strong>
                            </div>
                            <div>
                                <span>Category</span>
                                <strong>{selectedTicket.category}</strong>
                            </div>
                            <div>
                                <span>Assigned to</span>
                                <strong>
                                    <TicketUserId userId={selectedTicket.assignedTo} />
                                </strong>
                            </div>
                            <div>
                                <span>Created</span>
                                <strong>{formatTicketDate(selectedTicket.createdAt)}</strong>
                            </div>
                        </div>

                        <div className="agent-ticket-conversation">
                            <div className="agent-ticket-conversation-header">
                                <h3>Conversation</h3>
                                <span>{comments.length} comments</span>
                            </div>

                            {commentsLoading && (
                                <p className="agent-comments-status" role="status">
                                    Loading conversation...
                                </p>
                            )}

                            {commentsError && (
                                <div className="agent-comments-error" role="alert">
                                    <p>{commentsError}</p>
                                    <button
                                        type="button"
                                        onClick={() => setCommentsReloadKey((key) => key + 1)}
                                    >
                                        Retry
                                    </button>
                                </div>
                            )}

                            {!commentsLoading && !commentsError && comments.length === 0 && (
                                <div className="agent-comments-empty">
                                    No comments yet. Start the conversation below.
                                </div>
                            )}

                            {!commentsLoading && !commentsError && comments.length > 0 && (
                                <div className="agent-comments-list">
                                    {comments.map((comment) => (
                                        <article
                                            className="agent-comment"
                                            key={comment.commentId}
                                        >
                                            <div className="agent-comment-meta">
                                                <strong>{comment.authorName}</strong>
                                                <span>{formatTicketDate(comment.createdAt)}</span>
                                            </div>
                                            <p>{comment.content}</p>
                                        </article>
                                    ))}
                                </div>
                            )}

                            <div className="agent-comment-composer">
                                <textarea
                                    value={newComment}
                                    onChange={(event) => {
                                        setNewComment(event.target.value);
                                        setCommentSubmitError('');
                                    }}
                                    placeholder="Write a comment..."
                                    maxLength={5000}
                                    rows={3}
                                    disabled={commentSubmitting}
                                    aria-label="Write a ticket comment"
                                />

                                <div className="agent-comment-composer-footer">
                                    <span>{newComment.length}/5000</span>

                                    <button
                                        type="button"
                                        onClick={handleAddComment}
                                        disabled={
                                            commentSubmitting ||
                                            !newComment.trim() ||
                                            newComment.trim().length > 5000
                                        }
                                    >
                                        {commentSubmitting ? 'Sending...' : 'Send comment'}
                                    </button>
                                </div>

                                {commentSubmitError && (
                                    <p className="agent-comment-submit-error" role="alert">
                                        {commentSubmitError}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="agent-detail-note">
                            <span>✳</span>
                            <p>
                                Assign this request to an agent or change its current owner.
                            </p>
                        </div>

                        <Link
                            to={`/agent/tickets/${selectedTicket.ticketId}/assign`}
                            className="agent-detail-done"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textDecoration: 'none',
                                marginTop: '12px',
                            }}
                        >
                            Assign / Reassign ticket →
                        </Link>


                        <div className="agent-lifecycle-actions">
                            {selectedTicket.status === 'OPEN' && (
                                <button
                                    type="button"
                                    className="agent-lifecycle-action agent-lifecycle-start"
                                    disabled={lifecycleAction !== null}
                                    onClick={() => handleLifecycleAction('start')}
                                >
                                    {lifecycleAction === 'start' ? 'Starting...' : 'Start progress'}
                                </button>
                            )}

                            {selectedTicket.status === 'IN_PROGRESS' && (
                                <>
                                    <button
                                        type="button"
                                        className="agent-lifecycle-action agent-lifecycle-pending"
                                        disabled={lifecycleAction !== null}
                                        onClick={() => handleLifecycleAction('pending')}
                                    >
                                        {lifecycleAction === 'pending' ? 'Updating...' : 'Mark pending'}
                                    </button>

                                    <button
                                        type="button"
                                        className="agent-lifecycle-action agent-lifecycle-resolve"
                                        disabled={lifecycleAction !== null}
                                        onClick={() => handleLifecycleAction('resolve')}
                                    >
                                        {lifecycleAction === 'resolve' ? 'Resolving...' : 'Resolve ticket'}
                                    </button>
                                </>
                            )}

                            {selectedTicket.status === 'PENDING' && (
                                <button
                                    type="button"
                                    className="agent-lifecycle-action agent-lifecycle-resolve"
                                    disabled={lifecycleAction !== null}
                                    onClick={() => handleLifecycleAction('resolve')}
                                >
                                    {lifecycleAction === 'resolve' ? 'Resolving...' : 'Resolve ticket'}
                                </button>
                            )}

                            {selectedTicket.status === 'RESOLVED' && (
                                <button
                                    type="button"
                                    className="agent-lifecycle-action agent-lifecycle-close"
                                    disabled={lifecycleAction !== null}
                                    onClick={() => handleLifecycleAction('close')}
                                >
                                    {lifecycleAction === 'close' ? 'Closing...' : 'Close ticket'}
                                </button>
                            )}
                        </div>

                        {lifecycleError && (
                            <div className="agent-lifecycle-error" role="alert">
                                {lifecycleError}
                                <button
                                    type="button"
                                    onClick={() => setLifecycleError('')}
                                    aria-label="Dismiss error"
                                >
                                    ×
                                </button>
                            </div>
                        )}


                        <button
                            className="agent-detail-done"
                            type="button"
                            onClick={() => setSelectedTicket(null)}
                        >
                            Close details
                        </button>
                    </section>
                </div>
            )}
        </AgentLayout>
    );
}


export function TeamQueuePage() {
    const { user, accessToken } = useAuth();

    const [tickets, setTickets] = useState<TicketResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [actionTicketId, setActionTicketId] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);

    const [priorityFilter, setPriorityFilter] = useState('All priorities');
    const [categoryFilter, setCategoryFilter] = useState('All categories');
    const [categories, setCategories] = useState<TicketCategoryResponse[]>([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState('');

    useEffect(() => {
        let active = true;

        async function loadTickets() {
            if (!accessToken) {
                setLoadError('Your session is unavailable. Please sign in again.');
                setLoading(false);
                return;
            }

            setLoading(true);
            setLoadError('');

            try {
                const response = await getTickets(accessToken);

                if (active) {
                    setTickets(response);
                }
            } catch (err) {
                if (active) {
                    setLoadError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load the team queue.',
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadTickets();

        return () => {
            active = false;
        };
    }, [accessToken, reloadKey]);

    useEffect(() => {
        let active = true;

        async function loadCategories() {
            if (!accessToken) {
                setCategoriesError('Your session is unavailable. Please sign in again.');
                setCategoriesLoading(false);
                return;
            }

            setCategoriesLoading(true);
            setCategoriesError('');
            setCategories([]);

            try {
                const response = await getActiveTicketCategories(accessToken);

                if (active) {
                    setCategories(response);
                }
            } catch (err) {
                if (active) {
                    setCategoriesError(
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

    const queueTickets = useMemo(
        () =>
            tickets.filter(
                (ticket) =>
                    !ticket.assignedTo &&
                    isActiveTicket(ticket.status),
            ),
        [tickets],
    );

    const filteredTickets = useMemo(
        () =>
            queueTickets.filter((ticket) => {
                const matchesPriority =
                    priorityFilter === 'All priorities' ||
                    ticket.priority === priorityFilter;

                const matchesCategory =
                    categoryFilter === 'All categories' ||
                    ticket.categoryId === categoryFilter;

                return matchesPriority && matchesCategory;
            }),
        [queueTickets, priorityFilter, categoryFilter],
    );

    const urgentCount = queueTickets.filter(
        (ticket) => ticket.priority === 'CRITICAL',
    ).length;

    const highPriorityCount = queueTickets.filter(
        (ticket) => ticket.priority === 'HIGH',
    ).length;

    const assignedToMeCount = tickets.filter(
        (ticket) => ticket.assignedTo === user?.userId,
    ).length;

    async function takeOwnership(ticket: TicketResponse) {
        if (!accessToken || !user) {
            setActionError('Your session is unavailable. Please sign in again.');
            return;
        }

        setActionTicketId(ticket.ticketId);
        setActionError('');
        setConfirmation('');

        try {
            const updatedTicket = await assignTicket(
                ticket.ticketId,
                user.userId,
                accessToken,
            );

            setTickets((currentTickets) =>
                currentTickets.map((currentTicket) =>
                    currentTicket.ticketId === updatedTicket.ticketId
                        ? updatedTicket
                        : currentTicket,
                ),
            );

            setConfirmation(
                `${ticket.ticketNumber} has been assigned to you.`,
            );
        } catch (err) {
            setActionError(
                err instanceof Error
                    ? err.message
                    : 'Unable to take ownership of this ticket.',
            );
        } finally {
            setActionTicketId(null);
        }
    }

    function clearFilters() {
        setPriorityFilter('All priorities');
        setCategoryFilter('All categories');
    }

    return (
        <AgentLayout
            title="Team Queue"
            subtitle="Review unassigned requests and take ownership of tickets that need attention."
        >
            <div className="agent-stats-grid">
                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon purple">◫</span>
                        <span className="agent-stat-caption">Awaiting an owner</span>
                    </div>
                    <span className="agent-stat-number">{queueTickets.length}</span>
                    <span className="agent-stat-label">Unassigned tickets</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon red">!</span>
                        <span className="agent-stat-caption">Immediate attention</span>
                    </div>
                    <span className="agent-stat-number">{urgentCount}</span>
                    <span className="agent-stat-label">Urgent tickets</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon amber">↑</span>
                        <span className="agent-stat-caption">High priority</span>
                    </div>
                    <span className="agent-stat-number">{highPriorityCount}</span>
                    <span className="agent-stat-label">High priority tickets</span>
                </div>

                <div className="agent-stat-card">
                    <div className="agent-stat-top">
                        <span className="agent-stat-icon blue">✓</span>
                        <span className="agent-stat-caption">Your ownership</span>
                    </div>
                    <span className="agent-stat-number">{assignedToMeCount}</span>
                    <span className="agent-stat-label">Assigned to you</span>
                </div>
            </div>

            {confirmation && (
                <div className="agent-queue-confirmation">
                    <span>✓</span>
                    {confirmation}
                    <button
                        type="button"
                        onClick={() => setConfirmation('')}
                        aria-label="Dismiss confirmation"
                    >
                        ×
                    </button>
                </div>
            )}

            {actionError && (
                <div className="agent-queue-confirmation">
                    <span>!</span>
                    {actionError}
                    <button
                        type="button"
                        onClick={() => setActionError('')}
                        aria-label="Dismiss error"
                    >
                        ×
                    </button>
                </div>
            )}

            <div className="agent-section-heading">
                <div>
                    <h2>Unassigned tickets</h2>
                    <p>
                        Requests that are waiting for an agent to take ownership.
                    </p>
                </div>
                <span className="agent-record-count">
                    {filteredTickets.length} of {queueTickets.length} tickets
                </span>
            </div>

            <div className="agent-ticket-panel">
                <div className="agent-queue-toolbar">
                    <div className="agent-queue-toolbar-label">
                        <span>⌕</span>
                        Filter queue
                    </div>

                    <div className="agent-queue-filters">
                        <select
                            value={priorityFilter}
                            onChange={(event) => setPriorityFilter(event.target.value)}
                            aria-label="Filter by priority"
                        >
                            <option>All priorities</option>
                            <option value="CRITICAL">Urgent</option>
                            <option value="HIGH">High</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="LOW">Low</option>
                        </select>

                        <select
                            value={categoryFilter}
                            onChange={(event) => setCategoryFilter(event.target.value)}
                            aria-label="Filter by category"
                            disabled={categoriesLoading}
                        >
                            <option value="All categories">All categories</option>

                            {categories.map((category) => (
                                <option key={category.categoryId} value={category.categoryId}>
                                    {category.name}
                                </option>
                            ))}
                        </select>

                        {(priorityFilter !== 'All priorities' ||
                            categoryFilter !== 'All categories') && (
                                <button
                                    type="button"
                                    className="agent-queue-clear"
                                    onClick={clearFilters}
                                >
                                    Clear filters
                                </button>
                            )}
                    </div>
                    {categoriesError && (
                        <p role="alert">{categoriesError}</p>
                    )}
                </div>

                {loading ? (
                    <div className="agent-empty-state">
                        <h3>Loading team queue...</h3>
                        <p>Retrieving unassigned tickets from Voxera.</p>
                    </div>
                ) : loadError ? (
                    <div className="agent-empty-state">
                        <h3>Unable to load team queue</h3>
                        <p>{loadError}</p>
                        <button
                            type="button"
                            onClick={() => setReloadKey((current) => current + 1)}
                        >
                            Try again
                        </button>
                    </div>
                ) : filteredTickets.length > 0 ? (
                    <div className="agent-table-wrap">
                        <table className="agent-table agent-queue-table">
                            <thead>
                                <tr>
                                    <th>Ticket</th>
                                    <th>Requester</th>
                                    <th>Priority</th>
                                    <th>Category</th>
                                    <th>Created</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredTickets.map((ticket) => (
                                    <tr key={ticket.ticketId}>
                                        <td>
                                            <div className="agent-queue-ticket">
                                                <strong>{ticket.title}</strong>
                                                <span>{ticket.ticketNumber}</span>
                                            </div>
                                        </td>

                                        <td>
                                            <div className="agent-requester">
                                                <span className="agent-requester-avatar">ID</span>
                                                <span>{formatUserId(ticket.createdBy)}</span>
                                            </div>
                                        </td>

                                        <td>
                                            <PriorityBadge priority={ticket.priority} />
                                        </td>

                                        <td>
                                            {ticket.category.charAt(0) +
                                                ticket.category.slice(1).toLowerCase()}
                                        </td>

                                        <td className="agent-date">
                                            {formatTicketDate(ticket.createdAt)}
                                        </td>

                                        <td>
                                            <button
                                                type="button"
                                                className="agent-queue-take-button"
                                                disabled={actionTicketId !== null}
                                                onClick={() => takeOwnership(ticket)}
                                            >
                                                {actionTicketId === ticket.ticketId
                                                    ? 'Taking ownership...'
                                                    : 'Take ticket'}
                                                <span>→</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="agent-empty-state">
                        <span>✓</span>
                        <h3>
                            {queueTickets.length === 0
                                ? 'The queue is clear'
                                : 'No matching tickets'}
                        </h3>
                        <p>
                            {queueTickets.length === 0
                                ? 'There are currently no unassigned tickets waiting for an agent.'
                                : 'Try changing your filters to see more tickets.'}
                        </p>
                        {(priorityFilter !== 'All priorities' ||
                            categoryFilter !== 'All categories') && (
                                <button type="button" onClick={clearFilters}>
                                    Clear filters
                                </button>
                            )}
                    </div>
                )}

                <div className="agent-table-footer">
                    <span>
                        Showing <strong>{filteredTickets.length}</strong> unassigned tickets
                    </span>
                    <span>
                        {loading
                            ? 'Loading...'
                            : loadError
                                ? 'Unable to refresh'
                                : 'Live backend data · Manual assignment'}
                    </span>
                </div>
            </div>
        </AgentLayout>
    );
}


export function TicketAssignmentPage() {
    const { ticketId } = useParams<{ ticketId: string }>();
    const { user, accessToken } = useAuth();

    const [ticket, setTicket] = useState<TicketResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [assigning, setAssigning] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let active = true;

        async function loadTicket() {
            if (!ticketId) {
                setLoadError('No ticket reference was provided.');
                setLoading(false);
                return;
            }

            if (!accessToken) {
                setLoadError('Your session is unavailable. Please sign in again.');
                setLoading(false);
                return;
            }

            setLoading(true);
            setLoadError('');

            try {
                const response = await getTicket(ticketId, accessToken);

                if (active) {
                    setTicket(response);
                }
            } catch (err) {
                if (active) {
                    setLoadError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load the requested ticket.',
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadTicket();

        return () => {
            active = false;
        };
    }, [ticketId, accessToken, reloadKey]);

    async function handleAssignment() {
        if (!ticket || !user || !accessToken) {
            setActionError('Your session is unavailable. Please sign in again.');
            return;
        }

        if (ticket.assignedTo === user.userId) {
            return;
        }

        setAssigning(true);
        setActionError('');
        setConfirmation('');

        try {
            const updatedTicket = await assignTicket(
                ticket.ticketId,
                user.userId,
                accessToken,
            );

            setTicket(updatedTicket);
            setConfirmation(
                `${updatedTicket.ticketNumber} is now assigned to you.`,
            );
        } catch (err) {
            setActionError(
                err instanceof Error
                    ? err.message
                    : 'Unable to assign this ticket. Please try again.',
            );
        } finally {
            setAssigning(false);
        }
    }

    const assignedToMe =
        Boolean(ticket && user && ticket.assignedTo === user.userId);

    return (
        <AgentLayout
            title="Ticket Assignment"
            subtitle="Review ticket ownership and take responsibility for requests requiring support."
        >
            {loading ? (
                <div className="agent-ticket-panel">
                    <div className="agent-empty-state">
                        <h3>Loading ticket...</h3>
                        <p>Retrieving the latest ticket details from Voxera.</p>
                    </div>
                </div>
            ) : loadError ? (
                <div className="agent-ticket-panel">
                    <div className="agent-empty-state">
                        <h3>Unable to load ticket</h3>
                        <p>{loadError}</p>
                        <button
                            type="button"
                            onClick={() => setReloadKey((current) => current + 1)}
                        >
                            Try again
                        </button>
                        <Link
                            className="agent-assignment-back"
                            to="/agent/tickets"
                        >
                            Back to all tickets
                        </Link>
                    </div>
                </div>
            ) : !ticket ? (
                <div className="agent-ticket-panel">
                    <div className="agent-empty-state">
                        <h3>Ticket not found</h3>
                        <p>The requested ticket could not be found.</p>
                        <Link
                            className="agent-assignment-back"
                            to="/agent/tickets"
                        >
                            Back to all tickets
                        </Link>
                    </div>
                </div>
            ) : (
                <>
                    <div className="agent-assignment-back-row">
                        <Link
                            to="/agent/tickets"
                            className="agent-assignment-back"
                        >
                            ← Back to all tickets
                        </Link>
                        <span>Ticket assignment</span>
                    </div>

                    {confirmation && (
                        <div className="agent-queue-confirmation">
                            <span>✓</span>
                            {confirmation}
                        </div>
                    )}

                    {actionError && (
                        <div className="agent-empty-state">
                            <p>{actionError}</p>
                        </div>
                    )}

                    <div className="agent-assignment-layout">
                        <section className="agent-assignment-main">
                            <div className="agent-assignment-card">
                                <div className="agent-assignment-card-heading">
                                    <div>
                                        <span className="agent-detail-id">
                                            {ticket.ticketNumber}
                                        </span>
                                        <h2>{ticket.title}</h2>
                                        <p>
                                            Review the request before taking
                                            ownership.
                                        </p>
                                    </div>

                                    <StatusBadge status={ticket.status} />
                                </div>

                                <div className="agent-detail-badges">
                                    <PriorityBadge priority={ticket.priority} />
                                    <span className="agent-assignment-category">
                                        {ticket.category}
                                    </span>
                                </div>

                                <div className="agent-assignment-description">
                                    <span>REQUEST DESCRIPTION</span>
                                    <p>{ticket.description}</p>
                                </div>

                                <div className="agent-assignment-ticket-meta">
                                    <div>
                                        <span>Requester</span>
                                        <strong>
                                            {formatUserId(ticket.createdBy)}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Created</span>
                                        <strong>
                                            {formatTicketDate(ticket.createdAt)}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Current assignee</span>
                                        <strong>
                                            {formatUserId(ticket.assignedTo)}
                                        </strong>
                                    </div>
                                </div>
                            </div>

                            <div className="agent-assignment-card agent-assignment-form">
                                <div className="agent-assignment-card-heading">
                                    <div>
                                        <h2>Ticket ownership</h2>
                                        <p>
                                            Assign this ticket to your authenticated
                                            agent account.
                                        </p>
                                    </div>
                                </div>

                                <div className="agent-assignment-agent-list">
                                    <div className="agent-assignment-agent selected">
                                        <span className="agent-assignment-avatar">
                                            {user?.name
                                                ?.split(' ')
                                                .map((part) => part[0])
                                                .join('')
                                                .slice(0, 2)
                                                .toUpperCase() ?? 'AG'}
                                        </span>

                                        <span className="agent-assignment-agent-info">
                                            <strong>{user?.name ?? 'Current agent'}</strong>
                                            <span>
                                                {user?.role ?? 'AGENT'} · Your account
                                            </span>
                                        </span>

                                        <span className="agent-assignment-agent-meta">
                                            <span className="agent-agent-status available">
                                                {assignedToMe
                                                    ? 'Current owner'
                                                    : 'Available'}
                                            </span>
                                        </span>
                                    </div>
                                </div>

                                <div className="agent-assignment-form-footer">
                                    <span>
                                        {assignedToMe
                                            ? 'You already own this ticket.'
                                            : ticket.assignedTo
                                                ? 'This action will transfer ownership to you.'
                                                : 'This ticket is currently unassigned.'}
                                    </span>

                                    <button
                                        type="button"
                                        className="agent-assignment-submit"
                                        disabled={assigning || assignedToMe}
                                        onClick={handleAssignment}
                                    >
                                        {assigning
                                            ? 'Assigning...'
                                            : assignedToMe
                                                ? 'Already assigned to you'
                                                : ticket.assignedTo
                                                    ? 'Reassign to me'
                                                    : 'Assign to me'}
                                        <span>→</span>
                                    </button>
                                </div>
                            </div>
                        </section>

                        <aside className="agent-assignment-sidebar">
                            <div className="agent-assignment-summary">
                                <span className="agent-assignment-summary-icon">
                                    ♧
                                </span>
                                <h3>Assignment guidance</h3>
                                <p>
                                    Taking ownership makes you responsible for
                                    handling this support request.
                                </p>
                                <div>
                                    <span>Ticket priority</span>
                                    <PriorityBadge priority={ticket.priority} />
                                </div>
                                <div>
                                    <span>Ticket category</span>
                                    <strong>{ticket.category}</strong>
                                </div>
                            </div>

                            <div className="agent-assignment-summary agent-assignment-note">
                                <span className="agent-assignment-summary-icon">
                                    ✳
                                </span>
                                <h3>Assignment rules</h3>
                                <p>
                                    Assignment is saved through the Voxera backend.
                                    Assigning to another agent requires an
                                    integrated agent directory, which is not
                                    currently available.
                                </p>
                            </div>
                        </aside>
                    </div>
                </>
            )}
        </AgentLayout>
    );
}


type ManagedUser = UserManagementResponse;

export function UserManagementPage() {
    const { accessToken } = useAuth();

    const [users, setUsers] = useState<ManagedUser[]>([]);
    const [allUsers, setAllUsers] = useState<ManagedUser[]>([]);
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
    const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

    const [loading, setLoading] = useState(true);
    const [statsLoading, setStatsLoading] = useState(true);
    const [error, setError] = useState('');
    const [mutationError, setMutationError] = useState('');
    const [mutatingUserId, setMutatingUserId] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);

    // Fetch the complete user list for the global statistics.
    useEffect(() => {
        let active = true;

        async function loadAllUsers() {
            if (!accessToken) {
                setStatsLoading(false);
                return;
            }

            setStatsLoading(true);

            try {
                const response = await getAdminUsers(accessToken);

                if (active) {
                    setAllUsers(response);
                }
            } catch (err) {
                if (active) {
                    setMutationError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load user statistics.',
                    );
                }
            } finally {
                if (active) {
                    setStatsLoading(false);
                }
            }
        }

        loadAllUsers();

        return () => {
            active = false;
        };
    }, [accessToken, reloadKey]);

    // Fetch the table using the backend's search and filter parameters.
    useEffect(() => {
        let active = true;

        async function loadUsers() {
            if (!accessToken) {
                setError('Your session is unavailable. Please sign in again.');
                setLoading(false);
                return;
            }

            setLoading(true);
            setError('');

            try {
                const response = await getAdminUsers(
                    accessToken,
                    {
                        search: search.trim() || undefined,
                        role: roleFilter === 'ALL' ? undefined : roleFilter,
                        status: statusFilter === 'ALL' ? undefined : statusFilter,
                    },
                );

                if (active) {
                    setUsers(response);
                    setSelectedUserId((currentId) => {
                        if (currentId && response.some((user) => user.id === currentId)) {
                            return currentId;
                        }

                        return response[0]?.id ?? null;
                    });
                }
            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Unable to load workspace users.',
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        const timeoutId = window.setTimeout(loadUsers, 300);

        return () => {
            active = false;
            window.clearTimeout(timeoutId);
        };
    }, [accessToken, search, roleFilter, statusFilter, reloadKey]);

    const selectedUser =
        users.find((user) => user.id === selectedUserId) ?? null;

    const activeCount = allUsers.filter(
        (user) => user.status === 'ACTIVE',
    ).length;

    const agentCount = allUsers.filter(
        (user) => user.role === 'AGENT',
    ).length;

    const adminCount = allUsers.filter(
        (user) => user.role === 'ADMIN',
    ).length;

    async function updateUserRole(userId: string, role: UserRole) {
        if (!accessToken || mutatingUserId) {
            return;
        }

        setMutatingUserId(userId);
        setMutationError('');

        try {
            await updateAdminUserRole(userId, role, accessToken);
            setReloadKey((current) => current + 1);
        } catch (err) {
            setMutationError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update the user role.',
            );
        } finally {
            setMutatingUserId(null);
        }
    }

    async function toggleUserStatus(user: ManagedUser) {
        if (!accessToken || mutatingUserId) {
            return;
        }

        const nextStatus: UserStatus =
            user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

        setMutatingUserId(user.id);
        setMutationError('');

        try {
            await updateAdminUserStatus(user.id, nextStatus, accessToken);
            setReloadKey((current) => current + 1);
        } catch (err) {
            setMutationError(
                err instanceof Error
                    ? err.message
                    : 'Unable to update the user status.',
            );
        } finally {
            setMutatingUserId(null);
        }
    }

    return (
        <AgentLayout
            title="User Management"
            subtitle="Manage workspace users, access roles, and account status."
        >
            <div className="um-page">
                <div className="um-stats">
                    <div className="um-stat-card">
                        <span className="um-stat-label">TOTAL USERS</span>
                        <strong>{statsLoading ? '—' : allUsers.length}</strong>
                        <span className="um-stat-note">Registered accounts</span>
                    </div>
                    <div className="um-stat-card">
                        <span className="um-stat-label">ACTIVE USERS</span>
                        <strong>{statsLoading ? '—' : activeCount}</strong>
                        <span className="um-stat-note">Currently enabled</span>
                    </div>
                    <div className="um-stat-card">
                        <span className="um-stat-label">SUPPORT AGENTS</span>
                        <strong>{statsLoading ? '—' : agentCount}</strong>
                        <span className="um-stat-note">Agent accounts</span>
                    </div>
                    <div className="um-stat-card">
                        <span className="um-stat-label">ADMINISTRATORS</span>
                        <strong>{statsLoading ? '—' : adminCount}</strong>
                        <span className="um-stat-note">Admin accounts</span>
                    </div>
                </div>

                <div className="um-toolbar">
                    <div className="um-search">
                        <span>⌕</span>
                        <input
                            type="search"
                            placeholder="Search users by name, email, or ID..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>

                    <div className="um-filters">
                        <select
                            aria-label="Filter by role"
                            value={roleFilter}
                            onChange={(event) =>
                                setRoleFilter(event.target.value as 'ALL' | UserRole)
                            }
                        >
                            <option value="ALL">All roles</option>
                            <option value="EMPLOYEE">Employee</option>
                            <option value="AGENT">Agent</option>
                            <option value="ADMIN">Admin</option>
                        </select>

                        <select
                            aria-label="Filter by status"
                            value={statusFilter}
                            onChange={(event) =>
                                setStatusFilter(event.target.value as 'ALL' | UserStatus)
                            }
                        >
                            <option value="ALL">All statuses</option>
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                        </select>
                    </div>
                </div>

                {mutationError && (
                    <div className="um-demo-notice" role="alert">
                        <span>ⓘ</span>
                        {mutationError}
                    </div>
                )}

                {error && (
                    <div className="um-demo-notice" role="alert">
                        <span>ⓘ</span>
                        {error}
                    </div>
                )}

                <div className="um-content">
                    <div className="um-table-card">
                        <div className="um-table-heading">
                            <div>
                                <h2>Workspace users</h2>
                                <p>
                                    {loading
                                        ? 'Loading users...'
                                        : `${users.length} matching users`}
                                </p>
                            </div>
                        </div>

                        <div className="um-table-scroll">
                            <table className="um-table">
                                <thead>
                                    <tr>
                                        <th>User</th>
                                        <th>Role</th>
                                        <th>Status</th>
                                        <th>Department</th>
                                        <th />
                                    </tr>
                                </thead>
                                <tbody>
                                    {!loading && users.map((user) => (
                                        <tr
                                            key={user.id}
                                            className={
                                                selectedUserId === user.id ? 'selected' : ''
                                            }
                                            onClick={() => setSelectedUserId(user.id)}
                                        >
                                            <td>
                                                <div className="um-user-cell">
                                                    <div className="um-avatar">{user.initials}</div>
                                                    <div>
                                                        <strong>{user.name}</strong>
                                                        <span>{user.email}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <span className={`um-role ${user.role.toLowerCase()}`}>
                                                    {user.role}
                                                </span>
                                            </td>
                                            <td>
                                                <span className={`um-status ${user.status.toLowerCase()}`}>
                                                    <span />
                                                    {user.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                                                </span>
                                            </td>
                                            <td className="um-department">{user.department}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className="um-view-button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        setSelectedUserId(user.id);
                                                    }}
                                                >
                                                    View
                                                </button>
                                            </td>
                                        </tr>
                                    ))}

                                    {loading && (
                                        <tr>
                                            <td colSpan={5} className="um-empty">
                                                Loading users...
                                            </td>
                                        </tr>
                                    )}

                                    {!loading && users.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="um-empty">
                                                <strong>No users found</strong>
                                                <span>Try changing your search or filters.</span>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <aside className="um-details">
                        {selectedUser ? (
                            <>
                                <div className="um-details-heading">
                                    <span>USER DETAILS</span>
                                    <span className="um-details-id">{selectedUser.id}</span>
                                </div>

                                <div className="um-profile">
                                    <div className="um-profile-avatar">
                                        {selectedUser.initials}
                                    </div>
                                    <h2>{selectedUser.name}</h2>
                                    <p>{selectedUser.email}</p>
                                    <span className={`um-status ${selectedUser.status.toLowerCase()}`}>
                                        <span />
                                        {selectedUser.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                                    </span>
                                </div>

                                <div className="um-detail-divider" />

                                <div className="um-detail-fields">
                                    <div>
                                        <span>Department</span>
                                        <strong>{selectedUser.department}</strong>
                                    </div>
                                    <div>
                                        <span>Account created</span>
                                        <strong>{selectedUser.joined}</strong>
                                    </div>
                                    <div>
                                        <span>Last active</span>
                                        <strong />
                                    </div>
                                </div>

                                <div className="um-detail-divider" />

                                <div className="um-control">
                                    <label htmlFor="um-role-select">Access role</label>
                                    <select
                                        id="um-role-select"
                                        value={selectedUser.role}
                                        disabled={mutatingUserId !== null}
                                        onChange={(event) =>
                                            updateUserRole(
                                                selectedUser.id,
                                                event.target.value as UserRole,
                                            )
                                        }
                                    >
                                        <option value="EMPLOYEE">Employee</option>
                                        <option value="AGENT">Agent</option>
                                        <option value="ADMIN">Admin</option>
                                    </select>
                                    <p>Controls the user's workspace permissions.</p>
                                </div>

                                <div className="um-account-action">
                                    <div>
                                        <strong>
                                            {selectedUser.status === 'ACTIVE'
                                                ? 'Deactivate account'
                                                : 'Activate account'}
                                        </strong>
                                        <span>
                                            {selectedUser.status === 'ACTIVE'
                                                ? 'Prevent this user from accessing the workspace.'
                                                : 'Restore this user’s workspace access.'}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        className={
                                            selectedUser.status === 'ACTIVE'
                                                ? 'um-deactivate-button'
                                                : 'um-activate-button'
                                        }
                                        disabled={mutatingUserId !== null}
                                        onClick={() => toggleUserStatus(selectedUser)}
                                    >
                                        {mutatingUserId === selectedUser.id
                                            ? 'Saving...'
                                            : selectedUser.status === 'ACTIVE'
                                                ? 'Deactivate'
                                                : 'Activate'}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="um-no-selection">
                                <strong>
                                    {loading ? 'Loading user details...' : 'Select a user'}
                                </strong>
                                <span>
                                    {loading
                                        ? 'Please wait while the user list loads.'
                                        : 'Choose a user from the list to view their details.'}
                                </span>
                            </div>
                        )}
                    </aside>
                </div>
            </div>
        </AgentLayout>
    );
}


type SettingsSection =
    | 'General'
    | 'Tickets'
    | 'Workflow'
    | 'Notifications'
    | 'Voice Agent';

type VoxeraSettings = {
    workspaceName: string;
    organization: string;
    timezone: string;
    ticketPrefix: string;
    defaultPriority: 'Low' | 'Medium' | 'High' | 'Urgent';
    allowReopening: boolean;
    requireAssignment: boolean;
    notifyNewTicket: boolean;
    notifyAssignment: boolean;
    notifyStatusChange: boolean;
    notifyByEmail: boolean;
    notifyInApp: boolean;
    voiceEnabled: boolean;
    voiceGreeting: string;
    voiceLanguage: string;
};

const defaultVoxeraSettings: VoxeraSettings = {
    workspaceName: 'Voxera Support',
    organization: 'Voxera Technologies',
    timezone: 'Asia/Kolkata',
    ticketPrefix: 'VXR',
    defaultPriority: 'Medium',
    allowReopening: true,
    requireAssignment: false,
    notifyNewTicket: true,
    notifyAssignment: true,
    notifyStatusChange: true,
    notifyByEmail: true,
    notifyInApp: true,
    voiceEnabled: true,
    voiceGreeting: 'Hello! Welcome to Voxera Support. How can I help you today?',
    voiceLanguage: 'English',
};

const settingsNavigation: {
    name: SettingsSection;
    icon: string;
    description: string;
}[] = [
        {
            name: 'General',
            icon: '⚙',
            description: 'Workspace identity and regional preferences',
        },
        {
            name: 'Tickets',
            icon: '▤',
            description: 'Ticket defaults and categories',
        },
        {
            name: 'Workflow',
            icon: '⇄',
            description: 'Ticket lifecycle and assignment rules',
        },
        {
            name: 'Notifications',
            icon: '♧',
            description: 'Updates and notification preferences',
        },
        {
            name: 'Voice Agent',
            icon: '⌁',
            description: 'Voice support configuration',
        },
    ];


function toUiPriority(priority: AdminTicketPriority): VoxeraSettings['defaultPriority'] {
    const priorities: Record<AdminTicketPriority, VoxeraSettings['defaultPriority']> = {
        LOW: 'Low',
        MEDIUM: 'Medium',
        HIGH: 'High',
        CRITICAL: 'Urgent',
    };

    return priorities[priority];
}

function toApiPriority(priority: VoxeraSettings['defaultPriority']): AdminTicketPriority {
    const priorities: Record<VoxeraSettings['defaultPriority'], AdminTicketPriority> = {
        Low: 'LOW',
        Medium: 'MEDIUM',
        High: 'HIGH',
        Urgent: 'CRITICAL',
    };

    return priorities[priority];
}

function toUiSettings(response: WorkspaceSettingsResponse): VoxeraSettings {
    return {
        ...defaultVoxeraSettings,
        workspaceName: response.workspaceName,
        organization: response.organization,
        timezone: response.timezone,
        ticketPrefix: response.ticketPrefix,
        defaultPriority: toUiPriority(response.defaultPriority),
        allowReopening: response.allowReopening,
        requireAssignment: response.requireAssignment,
    };
}

export function AdministrationPage() {
    const { accessToken } = useAuth();

    const [activeSection, setActiveSection] =
        useState<SettingsSection>('General');
    const [settings, setSettings] = useState(defaultVoxeraSettings);
    const [saveMessage, setSaveMessage] = useState('');
    const [settingsLoading, setSettingsLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [settingsError, setSettingsError] = useState('');

    const [categories, setCategories] = useState<AdminTicketCategoryResponse[]>([]);
    const [categoriesLoading, setCategoriesLoading] = useState(false);
    const [categoryError, setCategoryError] = useState('');
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
    const [editingCategoryName, setEditingCategoryName] = useState('');

    useEffect(() => {
        if (!accessToken) return;

        let cancelled = false;

        async function loadSettings() {
            setSettingsLoading(true);
            setSettingsError('');

            try {
                const response = await getWorkspaceSettings(accessToken!);

                if (!cancelled) {
                    setSettings(toUiSettings(response));
                }
            } catch (error) {
                if (!cancelled) {
                    setSettingsError(
                        error instanceof Error
                            ? error.message
                            : 'Unable to load workspace settings.',
                    );
                }
            } finally {
                if (!cancelled) setSettingsLoading(false);
            }
        }

        void loadSettings();

        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    useEffect(() => {
        if (!accessToken || activeSection !== 'Tickets') return;

        let cancelled = false;

        async function loadCategories() {
            setCategoriesLoading(true);
            setCategoryError('');

            try {
                const response = await getAdminTicketCategories(accessToken!);

                if (!cancelled) setCategories(response);
            } catch (error) {
                if (!cancelled) {
                    setCategoryError(
                        error instanceof Error
                            ? error.message
                            : 'Unable to load ticket categories.',
                    );
                }
            } finally {
                if (!cancelled) setCategoriesLoading(false);
            }
        }

        void loadCategories();

        return () => {
            cancelled = true;
        };
    }, [accessToken, activeSection]);

    function updateSetting<K extends keyof VoxeraSettings>(
        key: K,
        value: VoxeraSettings[K],
    ) {
        setSettings((current) => ({ ...current, [key]: value }));
        setSaveMessage('');
        setSettingsError('');
    }

    function toggleSetting(key: keyof VoxeraSettings) {
        const currentValue = settings[key];

        if (typeof currentValue === 'boolean') {
            updateSetting(key, !currentValue);
        }
    }

    async function saveSettings() {
        if (!accessToken || saving) return;

        // Notifications and Voice Agent are intentionally outside this integration.
        if (activeSection === 'Notifications' || activeSection === 'Voice Agent') {
            setSaveMessage('These settings are not connected to the backend yet.');
            return;
        }

        setSaving(true);
        setSettingsError('');
        setSaveMessage('');

        try {
            const response = await updateWorkspaceSettings(accessToken, {
                workspaceName: settings.workspaceName.trim(),
                organization: settings.organization.trim(),
                timezone: settings.timezone,
                ticketPrefix: settings.ticketPrefix.trim().toUpperCase(),
                defaultPriority: toApiPriority(settings.defaultPriority),
                allowReopening: settings.allowReopening,
                requireAssignment: settings.requireAssignment,
            });

            setSettings(toUiSettings(response));
            setSaveMessage('Settings saved successfully.');
        } catch (error) {
            setSettingsError(
                error instanceof Error
                    ? error.message
                    : 'Unable to save workspace settings.',
            );
        } finally {
            setSaving(false);
        }
    }

    async function handleCreateCategory() {
        const name = newCategoryName.trim();

        if (!accessToken || !name) return;

        setCategoryError('');

        try {
            const created = await createTicketCategory(accessToken, name);
            setCategories((current) => [...current, created]);
            setNewCategoryName('');
        } catch (error) {
            setCategoryError(
                error instanceof Error ? error.message : 'Unable to create category.',
            );
        }
    }

    async function handleRenameCategory(categoryId: string) {
        const name = editingCategoryName.trim();

        if (!accessToken || !name) return;

        setCategoryError('');

        try {
            const updated = await renameTicketCategory(accessToken, categoryId, name);

            setCategories((current) =>
                current.map((category) =>
                    category.categoryId === categoryId ? updated : category,
                ),
            );

            setEditingCategoryId(null);
            setEditingCategoryName('');
        } catch (error) {
            setCategoryError(
                error instanceof Error ? error.message : 'Unable to rename category.',
            );
        }
    }

    async function handleToggleCategory(category: AdminTicketCategoryResponse) {
        if (!accessToken) return;

        setCategoryError('');

        try {
            const updated = category.active
                ? await deactivateTicketCategory(accessToken, category.categoryId)
                : await activateTicketCategory(accessToken, category.categoryId);

            setCategories((current) =>
                current.map((item) =>
                    item.categoryId === category.categoryId ? updated : item,
                ),
            );
        } catch (error) {
            setCategoryError(
                error instanceof Error
                    ? error.message
                    : 'Unable to update category status.',
            );
        }
    }

    const currentNavigation = settingsNavigation.find(
        (item) => item.name === activeSection,
    );

    return (
        <AgentLayout
            title="Administration"
            subtitle="Configure your workspace and manage support operations."
        >
            <div className="as-page">
                <div className="as-heading-row">
                    <div>
                        <span className="as-section-label">WORKSPACE CONFIGURATION</span>
                        <h2>Settings</h2>
                        <p>Manage how your Voxera support workspace operates.</p>
                    </div>
                    <span className="as-demo-indicator">
                        <span />
                        LIVE WORKSPACE SETTINGS
                    </span>
                </div>

                <div className="as-layout">
                    <aside className="as-navigation">
                        <div className="as-navigation-title">SETTINGS</div>

                        {settingsNavigation.map((item) => (
                            <button
                                type="button"
                                key={item.name}
                                className={`as-nav-item${activeSection === item.name ? ' active' : ''
                                    }`}
                                onClick={() => {
                                    setActiveSection(item.name);
                                    setSaveMessage('');
                                }}
                            >
                                <span className="as-nav-icon">{item.icon}</span>
                                <span className="as-nav-copy">
                                    <strong>{item.name}</strong>
                                    <small>{item.description}</small>
                                </span>
                                <span className="as-nav-arrow">›</span>
                            </button>
                        ))}

                        <div className="as-navigation-note">
                            <span>ⓘ</span>
                            General, ticket and workflow settings are saved to the workspace.
                        </div>
                    </aside>

                    <section className="as-panel">
                        <div className="as-panel-heading">
                            <div>
                                <h2>{activeSection}</h2>
                                <p>{currentNavigation?.description}</p>
                            </div>
                            <span className="as-panel-icon">
                                {currentNavigation?.icon}
                            </span>
                        </div>

                        {settingsLoading && (
                            <div className="as-section-content">
                                <p>Loading workspace settings...</p>
                            </div>
                        )}

                        {settingsError && (
                            <div className="as-section-content">
                                <p role="alert" className="as-error-message">{settingsError}</p>
                            </div>
                        )}

                        {!settingsLoading && activeSection === 'General' && (
                            <div className="as-section-content">
                                <div className="as-group-heading">
                                    <h3>Workspace information</h3>
                                    <p>Basic details used to identify your support workspace.</p>
                                </div>

                                <div className="as-form-grid">
                                    <div className="as-field">
                                        <label htmlFor="as-workspace">Workspace name</label>
                                        <input
                                            id="as-workspace"
                                            value={settings.workspaceName}
                                            onChange={(event) =>
                                                updateSetting('workspaceName', event.target.value)
                                            }
                                        />
                                    </div>

                                    <div className="as-field">
                                        <label htmlFor="as-organization">Organization</label>
                                        <input
                                            id="as-organization"
                                            value={settings.organization}
                                            onChange={(event) =>
                                                updateSetting('organization', event.target.value)
                                            }
                                        />
                                    </div>

                                    <div className="as-field as-field-full">
                                        <label htmlFor="as-timezone">Workspace timezone</label>
                                        <select
                                            id="as-timezone"
                                            value={settings.timezone}
                                            onChange={(event) =>
                                                updateSetting('timezone', event.target.value)
                                            }
                                        >
                                            <option value="Asia/Kolkata">
                                                India Standard Time (UTC+05:30)
                                            </option>
                                            <option value="Europe/London">
                                                London (UTC+00:00 / UTC+01:00)
                                            </option>
                                            <option value="Asia/Singapore">
                                                Singapore (UTC+08:00)
                                            </option>
                                            <option value="America/New_York">
                                                Eastern Time (UTC-05:00 / UTC-04:00)
                                            </option>
                                            <option value="UTC">Coordinated Universal Time (UTC)</option>
                                        </select>
                                        <small>
                                            Used for displaying ticket timestamps and activity.
                                        </small>
                                    </div>
                                </div>
                            </div>
                        )}

                        {!settingsLoading && activeSection === 'Tickets' && (
                            <div className="as-section-content">
                                <div className="as-group-heading">
                                    <h3>Ticket defaults</h3>
                                    <p>Set the default values used when new tickets are created.</p>
                                </div>

                                <div className="as-form-grid">
                                    <div className="as-field">
                                        <label htmlFor="as-prefix">Ticket number prefix</label>
                                        <input
                                            id="as-prefix"
                                            maxLength={10}
                                            value={settings.ticketPrefix}
                                            onChange={(event) =>
                                                updateSetting(
                                                    'ticketPrefix',
                                                    event.target.value.toUpperCase(),
                                                )
                                            }
                                        />
                                        <small>Example: {settings.ticketPrefix || 'VXR'}-1053</small>
                                    </div>

                                    <div className="as-field">
                                        <label htmlFor="as-priority">Default priority</label>
                                        <select
                                            id="as-priority"
                                            value={settings.defaultPriority}
                                            onChange={(event) =>
                                                updateSetting(
                                                    'defaultPriority',
                                                    event.target.value as VoxeraSettings['defaultPriority'],
                                                )
                                            }
                                        >
                                            <option value="Low">Low</option>
                                            <option value="Medium">Medium</option>
                                            <option value="High">High</option>
                                            <option value="Urgent">Urgent</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="as-group-heading as-group-secondary">
                                    <h3>Ticket categories</h3>
                                    <p>Manage the categories employees can select when creating tickets.</p>
                                </div>

                                <div className="as-category-manager">
                                    <div className="as-category-create">
                                        <input
                                            type="text"
                                            value={newCategoryName}
                                            maxLength={100}
                                            placeholder="Enter a category name"
                                            onChange={(event) => setNewCategoryName(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') {
                                                    void handleCreateCategory();
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            disabled={!newCategoryName.trim()}
                                            onClick={() => void handleCreateCategory()}
                                        >
                                            Add category
                                        </button>
                                    </div>

                                    {categoryError && (
                                        <p role="alert" className="as-error-message">{categoryError}</p>
                                    )}

                                    {categoriesLoading ? (
                                        <p>Loading categories...</p>
                                    ) : categories.length === 0 ? (
                                        <p>No categories found.</p>
                                    ) : (
                                        <div className="as-category-list">
                                            {categories.map((category) => (
                                                <div className="as-category-row" key={category.categoryId}>
                                                    {editingCategoryId === category.categoryId ? (
                                                        <>
                                                            <input
                                                                type="text"
                                                                value={editingCategoryName}
                                                                maxLength={100}
                                                                onChange={(event) =>
                                                                    setEditingCategoryName(event.target.value)
                                                                }
                                                            />
                                                            <button
                                                                type="button"
                                                                disabled={!editingCategoryName.trim()}
                                                                onClick={() =>
                                                                    void handleRenameCategory(category.categoryId)
                                                                }
                                                            >
                                                                Save
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingCategoryId(null);
                                                                    setEditingCategoryName('');
                                                                }}
                                                            >
                                                                Cancel
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <div className="as-category-name">
                                                                <strong>{category.name}</strong>
                                                                <span className={category.active ? 'active' : 'inactive'}>
                                                                    {category.active ? 'Active' : 'Inactive'}
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingCategoryId(category.categoryId);
                                                                    setEditingCategoryName(category.name);
                                                                }}
                                                            >
                                                                Rename
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleToggleCategory(category)}
                                                            >
                                                                {category.active ? 'Deactivate' : 'Activate'}
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {!settingsLoading && activeSection === 'Workflow' && (
                            <div className="as-section-content">
                                <div className="as-group-heading">
                                    <h3>Ticket lifecycle</h3>
                                    <p>Configure basic behavior for ticket handling.</p>
                                </div>

                                <div className="as-static-workflow">
                                    <span>AVAILABLE STATUSES</span>
                                    <div className="as-status-list">
                                        {['Open', 'In Progress', 'Pending', 'Resolved', 'Closed', 'Cancelled'].map(
                                            (status) => (
                                                <span key={status} className="as-status-chip">
                                                    <span />
                                                    {status}
                                                </span>
                                            ),
                                        )}
                                    </div>
                                    <small>
                                        These are the current Voxera ticket statuses. Their
                                        lifecycle definitions are not editable here.
                                    </small>
                                </div>

                                <div className="as-setting-list">
                                    <div className="as-setting-row">
                                        <div>
                                            <strong>Allow ticket reopening</strong>
                                            <p>
                                                Allow resolved tickets to be reopened when further
                                                attention is needed.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.allowReopening}
                                            className={`as-switch${settings.allowReopening ? ' enabled' : ''
                                                }`}
                                            onClick={() => toggleSetting('allowReopening')}
                                        >
                                            <span />
                                        </button>
                                    </div>

                                    <div className="as-setting-row">
                                        <div>
                                            <strong>Require assignment</strong>
                                            <p>
                                                Indicate that tickets should be assigned to an agent
                                                before work begins.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.requireAssignment}
                                            className={`as-switch${settings.requireAssignment ? ' enabled' : ''
                                                }`}
                                            onClick={() => toggleSetting('requireAssignment')}
                                        >
                                            <span />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeSection === 'Notifications' && (
                            <div className="as-section-content">
                                <div className="as-group-heading">
                                    <h3>Notification preferences</h3>
                                    <p>Choose which workspace events should generate notifications.</p>
                                </div>

                                <div className="as-setting-list">
                                    <div className="as-setting-row">
                                        <div>
                                            <strong>New ticket created</strong>
                                            <p>Notify when a new support ticket is submitted.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.notifyNewTicket}
                                            className={`as-switch${settings.notifyNewTicket ? ' enabled' : ''}`}
                                            onClick={() => toggleSetting('notifyNewTicket')}
                                        >
                                            <span />
                                        </button>
                                    </div>

                                    <div className="as-setting-row">
                                        <div>
                                            <strong>Ticket assigned</strong>
                                            <p>Notify the relevant user when a ticket is assigned.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.notifyAssignment}
                                            className={`as-switch${settings.notifyAssignment ? ' enabled' : ''}`}
                                            onClick={() => toggleSetting('notifyAssignment')}
                                        >
                                            <span />
                                        </button>
                                    </div>

                                    <div className="as-setting-row">
                                        <div>
                                            <strong>Ticket status changed</strong>
                                            <p>Notify when a ticket moves to another status.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.notifyStatusChange}
                                            className={`as-switch${settings.notifyStatusChange ? ' enabled' : ''}`}
                                            onClick={() => toggleSetting('notifyStatusChange')}
                                        >
                                            <span />
                                        </button>
                                    </div>
                                </div>

                                <div className="as-group-heading as-group-secondary">
                                    <h3>Delivery channels</h3>
                                    <p>Choose the channels enabled for workspace notifications.</p>
                                </div>

                                <div className="as-setting-list">
                                    <div className="as-setting-row">
                                        <div>
                                            <strong>Email notifications</strong>
                                            <p>Notification delivery through email.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.notifyByEmail}
                                            className={`as-switch${settings.notifyByEmail ? ' enabled' : ''}`}
                                            onClick={() => toggleSetting('notifyByEmail')}
                                        >
                                            <span />
                                        </button>
                                    </div>

                                    <div className="as-setting-row">
                                        <div>
                                            <strong>In-app notifications</strong>
                                            <p>Notification delivery inside the Voxera workspace.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={settings.notifyInApp}
                                            className={`as-switch${settings.notifyInApp ? ' enabled' : ''}`}
                                            onClick={() => toggleSetting('notifyInApp')}
                                        >
                                            <span />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeSection === 'Voice Agent' && (
                            <div className="as-section-content">
                                <div className="as-group-heading">
                                    <h3>Voice support</h3>
                                    <p>Configure the basic voice support experience.</p>
                                </div>

                                <div className="as-setting-row as-voice-enable">
                                    <div>
                                        <strong>Enable voice support</strong>
                                        <p>
                                            Show voice support as an available workspace capability.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={settings.voiceEnabled}
                                        className={`as-switch${settings.voiceEnabled ? ' enabled' : ''}`}
                                        onClick={() => toggleSetting('voiceEnabled')}
                                    >
                                        <span />
                                    </button>
                                </div>

                                <div className="as-form-grid as-voice-fields">
                                    <div className="as-field as-field-full">
                                        <label htmlFor="as-greeting">Welcome greeting</label>
                                        <textarea
                                            id="as-greeting"
                                            rows={3}
                                            value={settings.voiceGreeting}
                                            disabled={!settings.voiceEnabled}
                                            onChange={(event) =>
                                                updateSetting('voiceGreeting', event.target.value)
                                            }
                                        />
                                    </div>

                                    <div className="as-field">
                                        <label htmlFor="as-language">Language</label>
                                        <select
                                            id="as-language"
                                            value={settings.voiceLanguage}
                                            disabled={!settings.voiceEnabled}
                                            onChange={(event) =>
                                                updateSetting('voiceLanguage', event.target.value)
                                            }
                                        >
                                            <option value="English">English</option>
                                            <option value="Hindi">Hindi</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="as-voice-note">
                                    <span>ⓘ</span>
                                    These preferences are illustrative. No voice provider,
                                    speech service, or live agent connection is configured here.
                                </div>
                            </div>
                        )}

                        <div className="as-save-footer">
                            <div>
                                {saveMessage && (
                                    <span className="as-save-message">
                                        <span>✓</span>
                                        {saveMessage}
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                className="as-save-button"
                                onClick={() => void saveSettings()}
                                disabled={saving || settingsLoading}
                            >
                                {saving ? 'Saving...' : 'Save Changes'} <span>→</span>
                            </button>
                        </div>
                    </section>
                </div>
            </div>
        </AgentLayout>
    );
}


type VoiceMessage = {
    id: number;
    speaker: 'caller' | 'ai' | 'agent';
    text: string;
    time: string;
};

export function VoiceSupportPage() {
    const [sessionActive, setSessionActive] = React.useState(false);
    const [muted, setMuted] = React.useState(false);
    const [aiStatus, setAiStatus] = React.useState('Idle');
    const [messages, setMessages] = React.useState<VoiceMessage[]>([]);
    const [messageInput, setMessageInput] = React.useState('');
    const [sessionEnded, setSessionEnded] = React.useState(false);

    const startSession = () => {
        setSessionActive(true);
        setSessionEnded(false);
        setAiStatus('Listening');
        setMessages([
            {
                id: 1,
                speaker: 'caller',
                text: 'Hi, I am unable to connect to the office VPN. It keeps showing an authentication error.',
                time: '10:42 AM',
            },
            {
                id: 2,
                speaker: 'ai',
                text: 'I can help you with that. Are you able to sign in to other company applications?',
                time: '10:42 AM',
            },
            {
                id: 3,
                speaker: 'caller',
                text: 'Yes, email works fine. Only the VPN is giving me trouble.',
                time: '10:43 AM',
            },
        ]);
    };

    const endSession = () => {
        setSessionActive(false);
        setAiStatus('Session ended');
        setSessionEnded(true);
    };

    const sendMessage = () => {
        const text = messageInput.trim();

        if (!text || !sessionActive) return;

        setMessages((current) => [
            ...current,
            {
                id: Date.now(),
                speaker: 'agent',
                text,
                time: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                }),
            },
        ]);

        setMessageInput('');
        setAiStatus('Processing');
    };

    return (
        <AgentLayout
            title="Voice Support"
            subtitle="Manage live support conversations and assist users with AI-powered voice support."
        >
            <div className="voice-workspace">
                <section className="voice-panel voice-session-panel">
                    <div className="voice-panel-heading">
                        <div>
                            <span className="voice-section-label">SESSION</span>
                            <h2>Call controls</h2>
                        </div>
                        <span className={`voice-connection ${sessionActive ? 'connected' : ''}`}>
                            <span />
                            {sessionActive ? 'Connected' : 'Disconnected'}
                        </span>
                    </div>

                    <div className="voice-caller-card">
                        <div className="voice-caller-avatar">JD</div>
                        <h3>{sessionActive ? 'Jordan Davis' : 'No active caller'}</h3>
                        <p>{sessionActive ? 'Employee · IT Support' : 'Start a session to connect'}</p>
                        {sessionActive && <span className="voice-call-duration">00:01:24</span>}
                    </div>

                    <div className="voice-control-buttons">
                        {!sessionActive ? (
                            <button
                                type="button"
                                className="voice-start-button"
                                onClick={startSession}
                            >
                                <span>▶</span> Start Session
                            </button>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className={`voice-mute-button ${muted ? 'muted' : ''}`}
                                    onClick={() => setMuted(!muted)}
                                >
                                    {muted ? 'Unmute' : 'Mute'}
                                </button>
                                <button
                                    type="button"
                                    className="voice-end-button"
                                    onClick={endSession}
                                >
                                    End Session
                                </button>
                            </>
                        )}
                    </div>

                    <div className="voice-session-info">
                        <div><span>Session type</span><strong>AI-assisted support</strong></div>
                        <div><span>Assigned agent</span><strong>Alex Morgan</strong></div>
                        <div><span>Channel</span><strong>Voice</strong></div>
                    </div>
                </section>

                <section className="voice-panel voice-conversation-panel">
                    <div className="voice-panel-heading">
                        <div>
                            <span className="voice-section-label">LIVE CONVERSATION</span>
                            <h2>Conversation</h2>
                        </div>
                        <span className={`voice-ai-status ${sessionActive ? 'active' : ''}`}>
                            <span />
                            {aiStatus}
                        </span>
                    </div>

                    <div className={`voice-waveform ${sessionActive ? 'playing' : ''}`}>
                        {Array.from({ length: 36 }, (_, index) => (
                            <span
                                key={index}
                                style={{
                                    height: `${12 + ((index * 17) % 35)}px`,
                                }}
                            />
                        ))}
                    </div>
                    <p className="voice-waveform-caption">
                        {sessionActive
                            ? 'Voice activity detected · Live transcription enabled'
                            : 'Voice activity visualization'}
                    </p>

                    <div className="voice-transcript">
                        {messages.length === 0 ? (
                            <div className="voice-empty-state">
                                <span>⌁</span>
                                <strong>No conversation yet</strong>
                                <p>Start a session to see the live conversation.</p>
                            </div>
                        ) : (
                            messages.map((message) => (
                                <div className={`voice-message ${message.speaker}`} key={message.id}>
                                    <div className="voice-message-meta">
                                        <strong>
                                            {message.speaker === 'caller'
                                                ? 'Jordan Davis'
                                                : message.speaker === 'ai'
                                                    ? 'Voxera AI'
                                                    : 'Alex Morgan'}
                                        </strong>
                                        <span>{message.time}</span>
                                    </div>
                                    <p>{message.text}</p>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="voice-message-composer">
                        <input
                            type="text"
                            value={messageInput}
                            onChange={(event) => setMessageInput(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') sendMessage();
                            }}
                            placeholder={
                                sessionActive
                                    ? 'Add an agent note or response...'
                                    : 'Start a session to participate...'
                            }
                            disabled={!sessionActive}
                        />
                        <button
                            type="button"
                            onClick={sendMessage}
                            disabled={!sessionActive || !messageInput.trim()}
                        >
                            Send
                        </button>
                    </div>
                </section>

                <section className="voice-panel voice-context-panel">
                    <div className="voice-panel-heading">
                        <div>
                            <span className="voice-section-label">TICKET CONTEXT</span>
                            <h2>Related ticket</h2>
                        </div>
                        <span className="voice-ticket-priority">HIGH</span>
                    </div>

                    <div className="voice-ticket-card">
                        <span className="voice-ticket-number">VX-2026-0142</span>
                        <h3>Unable to connect to office VPN</h3>
                        <div className="voice-ticket-tags">
                            <span>In Progress</span>
                            <span>Network</span>
                        </div>
                        <div className="voice-ticket-details">
                            <div><span>Requester</span><strong>Jordan Davis</strong></div>
                            <div><span>Assigned to</span><strong>Alex Morgan</strong></div>
                            <div><span>Created</span><strong>Today, 9:18 AM</strong></div>
                        </div>
                        <span className="voice-demo-ticket-label">
                            Demo ticket reference — not linked to a live ticket
                        </span>
                    </div>

                    <div className="voice-ai-insights">
                        <span className="voice-section-label">AI ISSUE SUMMARY</span>
                        <p>
                            Employee can access email but receives an authentication
                            error when connecting to the corporate VPN.
                        </p>
                        <div className="voice-suggestion">
                            <strong>Suggested next steps</strong>
                            <ul>
                                <li>Verify VPN credentials and account status</li>
                                <li>Check MFA authentication</li>
                                <li>Review VPN client configuration</li>
                            </ul>
                        </div>
                    </div>

                    {sessionEnded && (
                        <div className="voice-ended-note">
                            Session ended. A demo session summary is ready.
                        </div>
                    )}
                </section>
            </div>

            <div className="voice-demo-notice">
                <span>ⓘ</span>
                Demo workspace — session controls and conversation are simulated.
                No microphone, telephony provider, or live AI agent is connected.
            </div>
        </AgentLayout>
    );
}


export function VoiceSessionSummaryPage() {
    const { sessionId } = useParams<{ sessionId: string }>();
    const [reviewed, setReviewed] = useState(false);
    const [followUpCreated, setFollowUpCreated] = useState(false);

    const transcript = [
        {
            time: '10:42 AM',
            speaker: 'Jordan Davis',
            role: 'caller',
            text: 'Hi, I am unable to connect to the office VPN. It keeps showing an authentication error.',
        },
        {
            time: '10:42 AM',
            speaker: 'Voxera AI',
            role: 'ai',
            text: 'I can help you with that. Are you able to sign in to other company applications?',
        },
        {
            time: '10:43 AM',
            speaker: 'Jordan Davis',
            role: 'caller',
            text: 'Yes, email works fine. Only the VPN is giving me trouble.',
        },
        {
            time: '10:44 AM',
            speaker: 'Voxera AI',
            role: 'ai',
            text: 'Understood. This may be related to your VPN credentials or multi-factor authentication. Let me check a few things.',
        },
        {
            time: '10:45 AM',
            speaker: 'Alex Morgan',
            role: 'agent',
            text: 'I have verified your account status. Your account is active. Let us refresh your VPN authentication and try again.',
        },
        {
            time: '10:48 AM',
            speaker: 'Jordan Davis',
            role: 'caller',
            text: 'That worked! I can connect to the VPN now. Thank you.',
        },
        {
            time: '10:49 AM',
            speaker: 'Voxera AI',
            role: 'ai',
            text: 'Great! Your VPN connection has been restored. Is there anything else I can help you with?',
        },
    ];

    return (
        <AgentLayout
            title="Session Summary"
            subtitle="Review the conversation, resolution, and follow-up details for this support session."
        >
            <div className="vss-page">
                <div className="vss-back-row">
                    <Link to="/agent/voice">← Back to Voice Support</Link>
                    <span className="vss-demo-tag">DEMO SESSION</span>
                </div>

                <section className="vss-overview">
                    <div className="vss-overview-main">
                        <div className="vss-outcome-icon">✓</div>
                        <div>
                            <span className="vss-section-label">SESSION OUTCOME</span>
                            <h2>Issue resolved successfully</h2>
                            <p>The caller confirmed that VPN access is working again.</p>
                        </div>
                    </div>
                    <span className="vss-resolved-badge">Resolved</span>
                </section>

                <div className="vss-stats">
                    <div className="vss-stat-card">
                        <span>SESSION ID</span>
                        <strong>{sessionId || 'VS-2026-0081'}</strong>
                    </div>
                    <div className="vss-stat-card">
                        <span>DURATION</span>
                        <strong>08 min 42 sec</strong>
                    </div>
                    <div className="vss-stat-card">
                        <span>STARTED AT</span>
                        <strong>Today, 10:42 AM</strong>
                    </div>
                    <div className="vss-stat-card">
                        <span>ENDED AT</span>
                        <strong>Today, 10:51 AM</strong>
                    </div>
                </div>

                <div className="vss-main-grid">
                    <div className="vss-primary-column">
                        <section className="vss-card">
                            <div className="vss-card-heading">
                                <div>
                                    <span className="vss-section-label">AI GENERATED</span>
                                    <h2>Conversation summary</h2>
                                </div>
                                <span className="vss-ai-tag">✦ Voxera AI</span>
                            </div>

                            <p className="vss-summary-text">
                                Jordan Davis contacted IT support because the corporate
                                VPN client was returning an authentication error. Other
                                company applications, including email, were working
                                normally.
                            </p>

                            <div className="vss-summary-divider" />

                            <div className="vss-summary-columns">
                                <div>
                                    <h3>Issue identified</h3>
                                    <p>
                                        VPN authentication failure despite an active
                                        employee account.
                                    </p>
                                </div>
                                <div>
                                    <h3>Resolution provided</h3>
                                    <p>
                                        Account status was verified and VPN
                                        authentication was refreshed successfully.
                                    </p>
                                </div>
                            </div>
                        </section>

                        <section className="vss-card">
                            <div className="vss-card-heading">
                                <div>
                                    <span className="vss-section-label">CALL RECORD</span>
                                    <h2>Conversation transcript</h2>
                                </div>
                                <span className="vss-message-count">
                                    {transcript.length} messages
                                </span>
                            </div>

                            <div className="vss-transcript">
                                {transcript.map((message, index) => (
                                    <div
                                        className={`vss-transcript-message ${message.role}`}
                                        key={index}
                                    >
                                        <div className="vss-transcript-marker">
                                            {message.role === 'caller'
                                                ? 'JD'
                                                : message.role === 'ai'
                                                    ? '✦'
                                                    : 'AM'}
                                        </div>
                                        <div className="vss-transcript-content">
                                            <div className="vss-transcript-meta">
                                                <strong>{message.speaker}</strong>
                                                <span>{message.time}</span>
                                            </div>
                                            <p>{message.text}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>

                    <div className="vss-secondary-column">
                        <section className="vss-card">
                            <div className="vss-card-heading">
                                <div>
                                    <span className="vss-section-label">PARTICIPANTS</span>
                                    <h2>Session details</h2>
                                </div>
                            </div>

                            <div className="vss-participant">
                                <div className="vss-person-avatar">JD</div>
                                <div>
                                    <strong>Jordan Davis</strong>
                                    <span>Caller · Employee</span>
                                </div>
                            </div>

                            <div className="vss-participant">
                                <div className="vss-person-avatar agent">AM</div>
                                <div>
                                    <strong>Alex Morgan</strong>
                                    <span>Assigned agent</span>
                                </div>
                            </div>

                            <div className="vss-detail-list">
                                <div><span>Session channel</span><strong>Voice</strong></div>
                                <div><span>AI assistance</span><strong>Enabled</strong></div>
                                <div><span>Messages exchanged</span><strong>7</strong></div>
                                <div><span>Session status</span><strong className="vss-text-success">Completed</strong></div>
                            </div>
                        </section>

                        <section className="vss-card">
                            <div className="vss-card-heading">
                                <div>
                                    <span className="vss-section-label">LINKED RECORD</span>
                                    <h2>Related ticket</h2>
                                </div>
                                <span className="vss-ticket-priority">HIGH</span>
                            </div>

                            <span className="vss-ticket-id">VX-2026-0142</span>
                            <h3 className="vss-ticket-title">
                                Unable to connect to office VPN
                            </h3>

                            <div className="vss-ticket-tags">
                                <span>Resolved</span>
                                <span>Network</span>
                            </div>

                            <div className="vss-detail-list">
                                <div><span>Requester</span><strong>Jordan Davis</strong></div>
                                <div><span>Assigned to</span><strong>Alex Morgan</strong></div>
                                <div><span>Priority</span><strong>High</strong></div>
                            </div>

                            <span className="vss-demo-ticket-label">
                                Demo ticket reference — not linked to a live ticket
                            </span>
                        </section>

                        <section className="vss-card vss-actions-card">
                            <span className="vss-section-label">SESSION ACTIONS</span>
                            <h2>Review and follow-up</h2>

                            <button
                                type="button"
                                className={`vss-review-button ${reviewed ? 'completed' : ''}`}
                                onClick={() => setReviewed(!reviewed)}
                            >
                                {reviewed ? '✓ Marked as Reviewed' : 'Mark as Reviewed'}
                            </button>

                            <button
                                type="button"
                                className="vss-followup-button"
                                onClick={() => setFollowUpCreated(true)}
                                disabled={followUpCreated}
                            >
                                {followUpCreated ? '✓ Follow-up Created' : '+ Create Follow-up'}
                            </button>

                            {followUpCreated && (
                                <p className="vss-action-feedback">
                                    Demo follow-up action completed successfully.
                                </p>
                            )}

                            <Link to="/agent/voice" className="vss-return-link">
                                Return to Voice Support
                            </Link>
                        </section>
                    </div>
                </div>
            </div>
        </AgentLayout>
    );
}

