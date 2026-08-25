import Plus from "lucide-solid/icons/plus";
import { Match, Switch } from "solid-js";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { errorMessage } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";

export function ResourceEmptyState(props: {
    error: unknown;
    total: number;
    emptyTitle: string;
    emptyDescription: string;
    createLabel: string;
    onRetry: () => void;
    onCreate: () => void;
    onClearQuery: () => void;
}) {
    const i18n = useI18n();
    return (
        <Switch>
            <Match when={props.error}>
                <EmptyState
                    title={i18n.t("errors.unknown")}
                    description={errorMessage(
                        props.error,
                        i18n.t("errors.unknown"),
                    )}
                    action={
                        <Button onClick={props.onRetry}>
                            {i18n.t("common.retry")}
                        </Button>
                    }
                />
            </Match>
            <Match when={props.total === 0}>
                <EmptyState
                    title={props.emptyTitle}
                    description={props.emptyDescription}
                    action={
                        <Button onClick={props.onCreate}>
                            <Plus data-icon="inline-start" aria-hidden="true" />
                            {props.createLabel}
                        </Button>
                    }
                />
            </Match>
            <Match when={true}>
                <EmptyState
                    title={i18n.t("common.noResults")}
                    action={
                        <Button variant="outline" onClick={props.onClearQuery}>
                            {i18n.t("common.clear")}
                        </Button>
                    }
                />
            </Match>
        </Switch>
    );
}
