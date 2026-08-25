import {
    createContext,
    createSignal,
    onMount,
    type ParentProps,
    useContext,
} from "solid-js";
import { asApiError, setUnauthorizedHandler } from "../api/client";
import type { ApiError } from "../api/errors";
import {
    createSession,
    deleteSession,
    getSession,
    type Session,
    type SessionCredentials,
} from "../api/session";
import type { SessionStatus } from "./types";

export interface SessionController {
    status: () => SessionStatus;
    session: () => Session | null;
    error: () => ApiError | null;
    startup: () => Promise<void>;
    login: (credentials: SessionCredentials) => Promise<Session>;
    logout: () => Promise<void>;
    markAnonymous: () => void;
}

const SessionContext = createContext<SessionController>();

export function createSessionController(): SessionController {
    const [status, setStatus] = createSignal<SessionStatus>("loading");
    const [session, setSession] = createSignal<Session | null>(null);
    const [error, setError] = createSignal<ApiError | null>(null);
    let startupPromise: Promise<void> | undefined;

    const markAnonymous = () => {
        setSession(null);
        setError(null);
        setStatus("anonymous");
    };

    const startup = () => {
        if (startupPromise) return startupPromise;
        setStatus("loading");
        startupPromise = getSession()
            .then((value) => {
                setSession(value);
                setError(null);
                setStatus("authenticated");
            })
            .catch((reason: unknown) => {
                const apiError = asApiError(reason);
                if (apiError.status === 401 && apiError.setupRequired) {
                    setSession(null);
                    setError(null);
                    setStatus("setup-required");
                    return;
                }
                if (apiError.status === 401) {
                    markAnonymous();
                    return;
                }
                setError(apiError);
                setStatus("error");
            })
            .finally(() => {
                startupPromise = undefined;
            });
        return startupPromise;
    };

    const login = async (credentials: SessionCredentials) => {
        setStatus("loading");
        try {
            const value = await createSession(credentials);
            setSession(value);
            setError(null);
            setStatus("authenticated");
            return value;
        } catch (reason) {
            const apiError = asApiError(reason);
            setError(apiError);
            setStatus(
                apiError.status === 401 && apiError.setupRequired
                    ? "setup-required"
                    : "anonymous",
            );
            throw apiError;
        }
    };

    const logout = async () => {
        await deleteSession();
        markAnonymous();
    };

    setUnauthorizedHandler(markAnonymous);
    return { status, session, error, startup, login, logout, markAnonymous };
}

export function SessionProvider(props: ParentProps) {
    const controller = createSessionController();
    onMount(() => void controller.startup());
    return (
        <SessionContext.Provider value={controller}>
            {props.children}
        </SessionContext.Provider>
    );
}

export function useSession(): SessionController {
    const context = useContext(SessionContext);
    if (!context)
        throw new Error("useSession must be used inside SessionProvider");
    return context;
}
