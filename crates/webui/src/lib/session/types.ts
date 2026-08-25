import type { ApiError } from "../api/errors";
import type { Session } from "../api/session";

export type SessionStatus =
    | "loading"
    | "setup-required"
    | "anonymous"
    | "authenticated"
    | "error";

export interface SessionSnapshot {
    status: SessionStatus;
    session: Session | null;
    error: ApiError | null;
}
