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