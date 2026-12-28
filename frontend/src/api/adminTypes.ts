export type UserRole = 'EMPLOYEE' | 'AGENT' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface UserManagementResponse {
    id: string;
    name: string;
    email: string;
    initials: string;
    department: string;
    role: UserRole;
    status: UserStatus;
    joined: string;
}

export interface AdminUserFilters {
    search?: string;
    role?: UserRole;
    status?: UserStatus;
}


export type AdminTicketPriority =
    | 'LOW'
    | 'MEDIUM'
    | 'HIGH'
    | 'CRITICAL';

export interface WorkspaceSettingsResponse {
    workspaceName: string;
    organization: string;
    timezone: string;
    ticketPrefix: string;
    defaultPriority: AdminTicketPriority;
    requireAssignment: boolean;
    allowReopening: boolean;
    updatedAt: string;
}

export interface UpdateWorkspaceSettingsRequest {
    workspaceName?: string;
    organization?: string;
    timezone?: string;
    ticketPrefix?: string;
    defaultPriority?: AdminTicketPriority;
    requireAssignment?: boolean;
    allowReopening?: boolean;
}

export interface AdminTicketCategoryResponse {
    categoryId: string;
    name: string;
    active: boolean;
    createdAt: string;
    updatedAt: string;
}
