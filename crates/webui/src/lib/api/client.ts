import { ApiError, parseApiError } from "./errors";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
    body?: unknown;
}

let unauthorizedHandler: (() => void) | undefined;

export function setUnauthorizedHandler(
    handler: (() => void) | undefined,
): void {
    unauthorizedHandler = handler;
}

export async function requestJson<T>(
    path: string,
    options: ApiRequestOptions = {},
): Promise<T> {
    const headers = new Headers(options.headers);
    if (options.body !== undefined && !headers.has("content-type")) {
        headers.set("content-type", "application/json");
    }
    const response = await fetch(path, {
        ...options,
        headers,
        credentials: "include",
        body:
            options.body === undefined
                ? undefined
                : JSON.stringify(options.body),
    });
    const contentType = response.headers.get("content-type") ?? "";
    let payload: unknown;
    if (response.status !== 204 && contentType.includes("application/json")) {
        try {
            payload = await response.json();
        } catch {
            payload = undefined;
        }
    }
    if (!response.ok) {
        const error = parseApiError(response.status, payload);
        if (error.status === 401) unauthorizedHandler?.();
        throw error;
    }
    return payload as T;
}

export async function requestEmpty(
    path: string,
    options: ApiRequestOptions = {},
): Promise<void> {
    await requestJson<unknown>(path, options);
}

export function isAbortError(error: unknown): boolean {
    return error instanceof DOMException && error.name === "AbortError";
}

export function asApiError(error: unknown): ApiError {
    if (error instanceof ApiError) return error;
    return new ApiError({
        status: 0,
        code: "network_error",
        message:
            error instanceof Error ? error.message : "Network request failed",
    });
}
