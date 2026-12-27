import { apiRequest } from './apiClient';
import type {
  CreateTicketCommentRequest,
  CreateTicketRequest,
  TicketCommentResponse,
  TicketResponse,
  TicketCategoryResponse
} from './ticketTypes';

export function getTickets(
  accessToken: string,
): Promise<TicketResponse[]> {
  return apiRequest<TicketResponse[]>('/api/v1/tickets', {
    accessToken,
  });
}

export function getTicket(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}`,
    { accessToken },
  );
}

export function createTicket(
  request: CreateTicketRequest,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>('/api/v1/tickets', {
    method: 'POST',
    body: request,
    accessToken,
  });
}

export function cancelTicket(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/cancel`,
    {
      method: 'POST',
      accessToken,
    },
  );
}

export function getTicketComments(
  ticketId: string,
  accessToken: string,
): Promise<TicketCommentResponse[]> {
  return apiRequest<TicketCommentResponse[]>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/comments`,
    { accessToken },
  );
}

export function addTicketComment(
  ticketId: string,
  request: CreateTicketCommentRequest,
  accessToken: string,
): Promise<TicketCommentResponse> {
  return apiRequest<TicketCommentResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/comments`,
    {
      method: 'POST',
      body: request,
      accessToken,
    },
  );
}


export function startTicket(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/start`,
    { method: 'POST', accessToken },
  );
}

export function markTicketPending(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/pending`,
    { method: 'POST', accessToken },
  );
}

export function resolveTicket(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/resolve`,
    { method: 'POST', accessToken },
  );
}

export function closeTicket(
  ticketId: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/close`,
    { method: 'POST', accessToken },
  );
}

export function assignTicket(
  ticketId: string,
  assignedTo: string,
  accessToken: string,
): Promise<TicketResponse> {
  return apiRequest<TicketResponse>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/assign`,
    {
      method: 'POST',
      body: { assignedTo },
      accessToken,
    },
  );
}

export function getActiveTicketCategories(
  accessToken: string,
): Promise<TicketCategoryResponse[]> {
  return apiRequest<TicketCategoryResponse[]>(
    '/api/v1/ticket-categories/active',
    { accessToken },
  );
}

