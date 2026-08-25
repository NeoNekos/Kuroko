import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/lib/i18n";

export function ProxiesPage() {
    const i18n = useI18n();

    return (
        <section class="flex w-full flex-col gap-4">
            <PageHeader title={i18n.t("proxies.title")} />
            <EmptyState title={i18n.t("common.previewData")} />
        </section>
    );
}
