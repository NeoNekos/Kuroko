export interface FieldIssue {
    code: string;
    message: string;
    meta?: unknown;
}

export interface ApiErrorPayload {
    code: string;
    message: string;
    request_id?: string;
    fields?: Record<string, FieldIssue>;
}

export interface ApiErrorOptions {
    status: number;
    code: string;
    message: string;
    requestId?: string;
    fields?: Record<string, FieldIssue>;
    setupRequired?: boolean;
}

export class ApiError extends Error {
    readonly status: number;
    readonly code: string;
    readonly requestId?: string;
    readonly fields: Record<string, FieldIssue>;
    readonly setupRequired: boolean;

    constructor(options: ApiErrorOptions) {
        super(options.message);
        this.name = "ApiError";
        this.status = options.status;
        this.code = options.code;
        this.requestId = options.requestId;
        this.fields = options.fields ?? {};
        this.setupRequired = options.setupRequired ?? false;
    }
}

export function isApiError(error: unknown): error is ApiError {
    return error instanceof ApiError;
}

export function fieldIssue(
    error: unknown,
    pointer: string,
): FieldIssue | undefined {
    return isApiError(error) ? error.fields[pointer] : undefined;
}

export function errorMessage(
    error: unknown,
    fallback = "Request failed",
): string {
    return isApiError(error)
        ? error.message
        : error instanceof Error
          ? error.message
          : fallback;
}

export function parseApiError(status: number, payload: unknown): ApiError {
    const value =
        payload && typeof payload === "object"
            ? (payload as Record<string, unknown>)
            : {};
    const rawError =
        value.error && typeof value.error === "object"
            ? (value.error as Record<string, unknown>)
            : value;
    const fields =
        rawError.fields && typeof rawError.fields === "object"
            ? (rawError.fields as Record<string, FieldIssue>)
            : undefined;
    return new ApiError({
        status,
        code:
            typeof rawError.code === "string"
                ? rawError.code
                : "request_failed",
        message:
            typeof rawError.message === "string"
                ? rawError.message
                : "Request failed",
        requestId:
            typeof rawError.request_id === "string"
                ? rawError.request_id
                : undefined,
        fields,
        setupRequired: value.setup_required === true,
    });
}
