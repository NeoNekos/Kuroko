import { useNavigate } from "@solidjs/router";
import { Button } from "@/components/button";
import { useI18n } from "@/lib/i18n";

export function NotFoundPage() {
    const i18n = useI18n();
    const navigate = useNavigate();

    return (
        <div class="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 text-center">
            <div class="text-5xl font-semibold text-muted-foreground/40">
                Not Found
            </div>
            <h1 class="text-lg font-semibold">{i18n.t("common.noResults")}</h1>
            <Button variant="outline" onClick={() => navigate("/overview")}>
                {i18n.t("nav.overview")}
            </Button>
        </div>
    );
}
