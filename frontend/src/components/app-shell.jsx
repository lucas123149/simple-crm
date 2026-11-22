import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { AppSidebar } from "@/components/app-sidebar";
import { TourProvider } from "@/components/tour-provider.jsx";
import { ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const TITLE_KEYS = {
  "/funil": "nav.funil",
  "/dashboard": "nav.dashboard",
  "/relatorios": "nav.relatorios",
  "/configuracoes": "nav.configuracoes",
  "/ia": "nav.ia",
  "/perfil": "nav.perfil",
};

function titleKeyFor(pathname) {
  const key = Object.keys(TITLE_KEYS).find((path) => pathname === path || pathname.startsWith(`${path}/`));
  return key ? TITLE_KEYS[key] : "pages.notFound.title";
}

export function AppShell() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <SidebarProvider>
      <TourProvider>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        {t("shell.skip")}
      </a>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b bg-background/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:px-5">
          <SidebarTrigger aria-label={t("sidebar.toggle")} data-tour="menu-toggle" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
          <h1 className="text-sm font-semibold tracking-tight">{t(titleKeyFor(pathname))}</h1>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="flex min-w-0 flex-1 flex-col p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none md:p-6 md:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div key={pathname.split("/")[1]} className="animate-crm-rise flex min-w-0 flex-1 flex-col">
            <Outlet />
          </div>
        </main>
      </SidebarInset>
      </TourProvider>
    </SidebarProvider>
  );
}
