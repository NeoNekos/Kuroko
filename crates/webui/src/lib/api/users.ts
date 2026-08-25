import { requestEmpty, requestJson } from "./client";
import type { Role } from "./session";

export interface User {
    id: number;
    username: string;
    role: Role;
    enabled: boolean;
    group_ids: number[];
    lifetime_cost_units: number;
    cost_limit_units: number | null;
    max_concurrency: number | null;
    created_at_ms: number;
    updated_at_ms: number;
    last_seen_at_ms: number | null;
}

export interface UserCollection {
    items: User[];
}

export interface UserInput {
    username: string;
    password?: string;
    role: Role;
    enabled?: boolean;
    group_ids?: number[];
    cost_limit_units?: number | null;
    max_concurrency?: number | null;
}

export function listUsers(signal?: AbortSignal): Promise<UserCollection> {
    return requestJson<UserCollection>("/api/v1/users", {
        method: "GET",
        signal,
    });
}

export function createUser(
    input: UserInput,
    signal?: AbortSignal,
): Promise<User> {
    return requestJson<User>("/api/v1/users", {
        method: "POST",
        body: input,
        signal,
    });
}

export function updateUser(
    id: number,
    input: Partial<UserInput>,
    signal?: AbortSignal,
): Promise<User> {
    return requestJson<User>(`/api/v1/users/${id}`, {
        method: "PATCH",
        body: input,
        signal,
    });
}

export function deleteUser(id: number, signal?: AbortSignal): Promise<void> {
    return requestEmpty(`/api/v1/users/${id}`, { method: "DELETE", signal });
}
