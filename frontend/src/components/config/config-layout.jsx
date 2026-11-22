import { Building2, Globe, ListChecks, Mail, Megaphone, Tags, Users, Webhook, Workflow } from "lucide-react";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation } from "react-router";
import { ListSkeleton } from "@/components/config/states";
import { cn } from "@/lib/utils";

export const SECTIONS = [
  { path: "funis", icon: Workflow },
  { path: "etapas", icon: ListChecks },
  { path: "formulario", icon: Building2 },
  { path: "tags", icon: Tags },
  { path: "origens", icon: Globe },
  { path: "campanhas", icon: Megaphone },
  { path: "equipe", icon: Users },
  { path: "webhooks", icon: Webhook },
  { path: "email", icon: Mail },
];

/** Navegação interna: coluna à esquerda no desktop, faixa rolável no celular. Cada seção tem a sua URL. */
export function ConfigLayout() {
  const { t } = useTranslation("config");
  const { search } = useLocation(); // mantém o funil escolhido (?funil=) ao trocar de seção
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 lg:flex-row lg:gap-8">
      <nav aria-label={t("nav.label")} className="-mx-4 shrink-0 overflow-x-auto px-4 lg:mx-0 lg:w-52 lg:overflow-visible lg:px-0">
        <ul className="flex gap-1 lg:flex-col">
          {SECTIONS.map(({ path, icon: Icon }) => (
            <li key={path} className="shrink-0">
              <NavLink
                to={{ pathname: `/configuracoes/${path}`, search }}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap coarse:min-h-11 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )
                }
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {t(`nav.${path}`)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <section className="flex min-w-0 flex-1 flex-col gap-5" aria-live="polite">
        <Suspense fallback={<ListSkeleton />}>
          <Outlet />
        </Suspense>
      </section>
    </div>
  );
}
