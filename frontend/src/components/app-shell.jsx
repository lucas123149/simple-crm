import { m } from "motion/react";
import { Outlet, useLocation } from "react-router";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const TITLES = {
  "/funil": "Funil",
  "/relatorios": "Relatórios",
  "/configuracoes": "Configurações",
  "/ia": "IA e API",
  "/perfil": "Perfil",
};

function titleFor(pathname) {
  const key = Object.keys(TITLES).find((path) => pathname === path || pathname.startsWith(`${path}/`));
  return key ? TITLES[key] : "Página não encontrada";
}

export function AppShell() {
  const { pathname } = useLocation();
  return (
    <SidebarProvider>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur md:px-5">
          <SidebarTrigger aria-label="Abrir ou recolher o menu" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
          <h1 className="text-sm font-semibold tracking-tight">{titleFor(pathname)}</h1>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
          </div>
        </header>
        <main id="conteudo" tabIndex={-1} className="flex flex-1 flex-col p-4 outline-none md:p-6">
          <m.div
            key={pathname}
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
