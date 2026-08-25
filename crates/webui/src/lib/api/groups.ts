import { requestEmpty, requestJson } from "./client";

export interface Group {
    id: number;
    name: string;
    description: string;
    enabled: boolean;
    multiplier: number;
    created_at_ms: number;
    updated_at_ms: number;
}

export interface GroupCollection {
    items: Group[];
}

export interface GroupInput {
    name: string;
    description?: string;
    enabled?: boolean;
    multiplier?: number;
}

export function listGroups(signal?: AbortSignal): Promise<GroupCollection> {
    return requestJson<GroupCollection>("/api/v1/groups", {
        method: "GET",
        signal,
    });
}

/**
 * The groups granted to the signed-in actor, which is the set an AccessKey may
 * select. Root reads every group from the unscoped collection, but a grant is
 * still something Root has to hold.
 */
export function listOwnGroups(signal?: AbortSignal): Promise<GroupCollection> {
    return requestJson<GroupCollection>("/api/v1/groups?scope=self", {
        method: "GET",
        signal,
    });
}

export function createGroup(
    input: GroupInput,
    signal?: AbortSignal,
): Promise<Group> {
    return requestJson<Group>("/api/v1/groups", {
        method: "POST",
        body: input,
        signal,
    });
}

export function updateGroup(
    id: number,
    input: Partial<GroupInput>,
    signal?: AbortSignal,
): Promise<Group> {
    return requestJson<Group>(`/api/v1/groups/${id}`, {
        method: "PATCH",
        body: input,
        signal,
    });
}

export function deleteGroup(id: number, signal?: AbortSignal): Promise<void> {
    return requestEmpty(`/api/v1/groups/${id}`, { method: "DELETE", signal });
}
