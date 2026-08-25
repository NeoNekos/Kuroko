import { showToast } from "@/components/toast";
import { errorMessage } from "@/lib/api/errors";
import type { useI18n } from "@/lib/i18n";
import { showErrorToast } from "@/page/feature/error-toast";

/**
 * Applies one mutation per item, then refreshes the owning list. Partial
 * failure still refreshes, so the table reflects whatever did succeed.
 */
export async function runBatch<T>(options: {
    items: T[];
    mutate: (item: T) => Promise<unknown>;
    refetch: () => unknown;
    onSuccess: () => void;
    title: string;
    setBusy: (value: boolean) => void;
    i18n: ReturnType<typeof useI18n>;
}): Promise<void> {
    options.setBusy(true);
    try {
        const results = await Promise.allSettled(
            options.items.map((item) => options.mutate(item)),
        );
        const failed = results.find((result) => result.status === "rejected");
        let refreshError: unknown;
        try {
            await options.refetch();
        } catch (reason) {
            refreshError = reason;
        }
        if (failed?.status === "rejected") throw failed.reason;
        if (refreshError) throw refreshError;
        options.onSuccess();
        showToast({
            title: options.title,
            description: options.i18n.t("batch.completed", {
                count: options.items.length,
            }),
            tone: "success",
            closeLabel: options.i18n.t("common.close"),
        });
    } catch (reason) {
        showErrorToast(
            reason,
            options.i18n,
            errorMessage(reason, options.i18n.t("errors.unknown")),
        );
    } finally {
        options.setBusy(false);
    }
}
