import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/lib/i18n";

export function AccessKeysPage() {
    const i18n = useI18n();

    return (
        <section class="flex w-full flex-col gap-4">
            <PageHeader title={i18n.t("accessKeys.title")} />
            <EmptyState title={i18n.t("common.previewData")} />
        </section>
    );
}
