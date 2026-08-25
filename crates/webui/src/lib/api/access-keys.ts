import { requestEmpty, requestJson } from "./client";

export interface AccessKey {
    id: number;
    name: string;
    secret: string;
    group_id: number;
    enabled: boolean;
    allowed_models: string[];
    lifetime_cost_units: number;
    cost_limit_units: number | null;
    max_concurrency: number | null;
    expires_at_ms: number | null;
    last_used_at_ms: number | null;
    created_at_ms: number;
    updated_at_ms: number;
}

export interface AccessKeyCollection {
    items: AccessKey[];
}

export interface AccessKeyInput {
    name: string;
    group_id: number;
    enabled?: boolean;
    allowed_models?: string[];
    cost_limit_units?: number | null;
    max_concurrency?: number | null;
    expires_at_ms?: number | null;
}

export function listAccessKeys(
    signal?: AbortSignal,
): Promise<AccessKeyCollection> {
    return requestJson<AccessKeyCollection>("/api/v1/access-keys", {
        method: "GET",
        signal,
    });
}

export function createAccessKey(
    input: AccessKeyInput,
    signal?: AbortSignal,
): Promise<AccessKey> {
    return requestJson<AccessKey>("/api/v1/access-keys", {
        method: "POST",
        body: input,
        signal,
    });
}

export function updateAccessKey(
    id: number,
    input: Partial<AccessKeyInput>,
    signal?: AbortSignal,
): Promise<AccessKey> {
    return requestJson<AccessKey>(`/api/v1/access-keys/${id}`, {
        method: "PATCH",
        body: input,
        signal,
    });
}

export function deleteAccessKey(
    id: number,
    signal?: AbortSignal,
): Promise<void> {
    return requestEmpty(`/api/v1/access-keys/${id}`, {
        method: "DELETE",
        signal,
    });
}
