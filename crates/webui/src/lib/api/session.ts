import { requestEmpty, requestJson } from "./client";

export type Role = "root" | "admin" | "user";

export interface SessionUser {
    id: number;
    username: string;
    role: Role;
}

export interface Session {
    user: SessionUser;
    created_at_ms: number;
    last_seen_at_ms: number;
    idle_expires_at_ms: number;
    absolute_expires_at_ms: number;
}

export interface SessionCredentials {
    username: string;
    password: string;
    bootstrap_token?: string;
}

export function getSession(signal?: AbortSignal): Promise<Session> {
    return requestJson<Session>("/api/v1/session", { method: "GET", signal });
}

export function createSession(
    credentials: SessionCredentials,
    signal?: AbortSignal,
): Promise<Session> {
    return requestJson<Session>("/api/v1/session", {
        method: "POST",
        body: credentials,
        signal,
    });
}

export function deleteSession(signal?: AbortSignal): Promise<void> {
    return requestEmpty("/api/v1/session", { method: "DELETE", signal });
}
