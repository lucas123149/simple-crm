import { Suspense, lazy } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router";
import { LogoMark } from "@/components/logo";
import { BoardSkeleton } from "@/components/funil/board-skeleton";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth.jsx";
import { homePath, roleFor } from "@/lib/nav.js";
import {
  ForbiddenPage,
  NotFoundPage,
} from "@/pages/placeholders.jsx";

// Login e shell em chunks separados: quem abre o login não baixa a sidebar (e vice-versa).
const LoginPage = lazy(() => import("@/pages/login.jsx").then((m) => ({ default: m.LoginPage })));
const FunilPage = lazy(() => import("@/pages/funil.jsx").then((m) => ({ default: m.FunilPage })));
const FunilIndex = lazy(() => import("@/pages/funil.jsx").then((m) => ({ default: m.FunilIndex })));
const PerfilPage = lazy(() => import("@/pages/perfil.jsx").then((m) => ({ default: m.PerfilPage })));
const ConfigLayout = lazy(() => import("@/components/config/config-layout.jsx").then((m) => ({ default: m.ConfigLayout })));
const EtapasSection = lazy(() => import("@/pages/config/etapas.jsx"));
const FormularioSection = lazy(() => import("@/pages/config/formulario.jsx"));
const TagsSection = lazy(() => import("@/pages/config/tags.jsx"));
const OrigensSection = lazy(() => import("@/pages/config/origens.jsx"));
const EquipeSection = lazy(() => import("@/pages/config/equipe.jsx"));
const CampanhasSection = lazy(() => import("@/pages/config/campanhas.jsx"));
const WebhooksSection = lazy(() => import("@/pages/config/webhooks.jsx"));
const EmailSection = lazy(() => import("@/pages/config/email.jsx"));
const DashboardPage = lazy(() => import("@/pages/dashboard.jsx"));
const RelatoriosPage = lazy(() => import("@/pages/relatorios.jsx"));
const IaPage = lazy(() => import("@/pages/ia.jsx"));
const FunisSection = lazy(() => import("@/pages/config/funis.jsx"));
const DealSheet = lazy(() => import("@/components/funil/deal-sheet.jsx"));
const AppShell = lazy(() => import("@/components/app-shell.jsx").then((m) => ({ default: m.AppShell })));

function Splash({ children }) {
  return (
    <div className="grid min-h-svh place-items-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-12 animate-pulse" />
        {children}
      </div>
    </div>
  );
}

/** Só entra quem tem sessão; sem ela, vai ao login e volta para onde estava. */
function RequireAuth() {
  const { t } = useTranslation();
  const { status, retry } = useAuth();
  const location = useLocation();
  if (status === "loading") return <Splash><span className="sr-only" role="status">{t("loading")}</span></Splash>;
  if (status === "error") {
    return (
      <Splash>
        <p className="text-sm text-muted-foreground">{t("splash.serverError")}</p>
        <Button onClick={() => retry()}>{t("actions.retry")}</Button>
      </Splash>
    );
  }
  if (status === "anon") {
    const from = location.pathname + location.search;
    return <Navigate to="/login" replace state={from === "/" ? undefined : { from }} />;
  }
  return <AppShell />;
}

/** A raiz leva à página inicial do papel. Roda dentro do RequireAuth, então o /me já chegou (sem flash). */
function HomeRedirect() {
  const { me } = useAuth();
  return <Navigate to={homePath(me.roles)} replace />;
}

/** O backend já barra; aqui só evitamos mostrar uma tela que daria 403. */
function RequireRole() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const role = roleFor(pathname);
  return role && !me.roles[role] ? (
    <ForbiddenPage />
  ) : (
    <Suspense fallback={<BoardSkeleton />}>
      <Outlet />
    </Suspense>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Splash />}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<HomeRedirect />} />
        <Route
          path="perfil"
          element={
            <Suspense fallback={<BoardSkeleton />}>
              <PerfilPage />
            </Suspense>
          }
        />
        <Route element={<RequireRole />}>
          <Route path="funil" element={<FunilIndex />} />
          <Route path="funil/:pipelineId" element={<FunilPage />}>
            <Route
              path="negocios/:dealId"
              element={
                <Suspense fallback={null}>
                  <DealSheet />
                </Suspense>
              }
            />
          </Route>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="relatorios/*" element={<RelatoriosPage />} />
          <Route path="configuracoes" element={<ConfigLayout />}>
            <Route index element={<Navigate to="funis" replace />} />
            <Route path="funis" element={<FunisSection />} />
            <Route path="etapas" element={<EtapasSection />} />
            <Route path="formulario" element={<FormularioSection />} />
            <Route path="tags" element={<TagsSection />} />
            <Route path="origens" element={<OrigensSection />} />
            <Route path="campanhas" element={<CampanhasSection />} />
            <Route path="equipe" element={<EquipeSection />} />
            <Route path="webhooks" element={<WebhooksSection />} />
            <Route path="email" element={<EmailSection />} />
            <Route path="*" element={<Navigate to="funis" replace />} />
          </Route>
          <Route path="ia/*" element={<IaPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
