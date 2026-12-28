import { apiRequest } from './apiClient';
import type {
    AdminUserFilters,
    UserManagementResponse,
    UserRole,
    UserStatus,
    WorkspaceSettingsResponse,
    UpdateWorkspaceSettingsRequest,
    TicketCategoryResponse,
} from './adminTypes';

export function getAdminUsers(
    accessToken: string,
    filters: AdminUserFilters = {},
): Promise<UserManagementResponse[]> {
    const params = new URLSearchParams();

    if (filters.search?.trim()) {
        params.set('search', filters.search.trim());
    }

    if (filters.role) {
        params.set('role', filters.role);
    }

    if (filters.status) {
        params.set('status', filters.status);
    }

    const query = params.toString();
    const path = `/api/v1/admin/users${query ? `?${query}` : ''}`;

    return apiRequest<UserManagementResponse[]>(path, {
        accessToken,
    });
}

export function updateAdminUserRole(
    userId: string,
    role: UserRole,
    accessToken: string,
): Promise<UserManagementResponse> {
    return apiRequest<UserManagementResponse>(
        `/api/v1/admin/users/${encodeURIComponent(userId)}/role`,
        {
            method: 'PATCH',
            accessToken,
            body: { role },
        },
    );
}

export function updateAdminUserStatus(
    userId: string,
    status: UserStatus,
    accessToken: string,
): Promise<UserManagementResponse> {
    return apiRequest<UserManagementResponse>(
        `/api/v1/admin/users/${encodeURIComponent(userId)}/status`,
        {
            method: 'PATCH',
            accessToken,
            body: { status },
        },
    );
}


export function getWorkspaceSettings(
    accessToken: string,
): Promise<WorkspaceSettingsResponse> {
    return apiRequest<WorkspaceSettingsResponse>(
        '/api/v1/admin/settings',
        { accessToken },
    );
}

export function updateWorkspaceSettings(
    accessToken: string,
    updates: UpdateWorkspaceSettingsRequest,
): Promise<WorkspaceSettingsResponse> {
    return apiRequest<WorkspaceSettingsResponse>(
        '/api/v1/admin/settings',
        {
            method: 'PATCH',
            accessToken,
            body: updates,
        },
    );
}

export function getAdminTicketCategories(
    accessToken: string,
): Promise<TicketCategoryResponse[]> {
    return apiRequest<TicketCategoryResponse[]>(
        '/api/v1/ticket-categories',
        { accessToken },
    );
}

export function createTicketCategory(
    accessToken: string,
    name: string,
): Promise<TicketCategoryResponse> {
    return apiRequest<TicketCategoryResponse>(
        '/api/v1/ticket-categories',
        {
            method: 'POST',
            accessToken,
            body: { name },
        },
    );
}

export function renameTicketCategory(
    accessToken: string,
    categoryId: string,
    name: string,
): Promise<TicketCategoryResponse> {
    return apiRequest<TicketCategoryResponse>(
        `/api/v1/ticket-categories/${encodeURIComponent(categoryId)}/name`,
        {
            method: 'PATCH',
            accessToken,
            body: { name },
        },
    );
}

export function activateTicketCategory(
    accessToken: string,
    categoryId: string,
): Promise<TicketCategoryResponse> {
    return apiRequest<TicketCategoryResponse>(
        `/api/v1/ticket-categories/${encodeURIComponent(categoryId)}/activate`,
        {
            method: 'PATCH',
            accessToken,
        },
    );
}

export function deactivateTicketCategory(
    accessToken: string,
    categoryId: string,
): Promise<TicketCategoryResponse> {
    return apiRequest<TicketCategoryResponse>(
        `/api/v1/ticket-categories/${encodeURIComponent(categoryId)}/deactivate`,
        {
            method: 'PATCH',
            accessToken,
        },
    );
}
