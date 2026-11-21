import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

/** Placeholder de tela que ainda vai ser entregue. `page` é a chave em common.json > pages. */
export function ComingSoon({ icon: Icon, page }) {
  const { t } = useTranslation();
  const items = t(`pages.${page}.items`, { returnObjects: true });
  return (
    <Empty className="w-full max-w-xl flex-none self-center rounded-xl border bg-card">
      <EmptyHeader>
        <div className="animate-in zoom-in-75 fade-in duration-300 motion-reduce:animate-none">
          <EmptyMedia variant="icon" className="size-12 bg-secondary text-secondary-foreground">
            <Icon />
          </EmptyMedia>
        </div>
        <Badge variant="secondary">{t("pages.badge")}</Badge>
        <EmptyTitle className="text-xl">{t(`pages.${page}.title`)}</EmptyTitle>
        <EmptyDescription>{t(`pages.${page}.description`)}</EmptyDescription>
      </EmptyHeader>
      {Array.isArray(items) && items.length > 0 && (
        <EmptyContent>
          <ul className="flex flex-col gap-2 text-left text-sm text-muted-foreground">
            {items.map((item, index) => (
              <li key={item} className="animate-in fade-in slide-in-from-left-1.5 flex items-start gap-2 duration-200 motion-reduce:animate-none fill-mode-both" style={{ animationDelay: `${100 + index * 60}ms` }}>
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </EmptyContent>
      )}
    </Empty>
  );
}
