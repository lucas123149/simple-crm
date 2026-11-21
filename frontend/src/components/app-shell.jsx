import { m } from "motion/react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const TITLE_KEYS = {
  "/funil": "nav.funil",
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
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        {t("shell.skip")}
      </a>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur md:px-5">
          <SidebarTrigger aria-label={t("sidebar.toggle")} />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
          <h1 className="text-sm font-semibold tracking-tight">{t(titleKeyFor(pathname))}</h1>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="flex flex-1 flex-col p-4 outline-none md:p-6">
          <m.div
            key={pathname.split("/")[1]}
            className="flex flex-1 flex-col"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <Outlet />
          </m.div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
