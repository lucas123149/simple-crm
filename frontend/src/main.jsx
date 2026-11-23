import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { ConfirmProvider } from "@/components/confirm-provider.jsx";
import App from "@/App.jsx";
import { applyBrand } from "@/config/brand.js";
import { loadRemoteConfig } from "@/config/remote.js";
import { applyDefaultLocale, i18nReady } from "@/i18n/index.js";
import { AuthProvider } from "@/lib/auth.jsx";
import { trackScrolling } from "@/lib/scrollbars.js";
import { trackVisualViewport } from "@/lib/viewport.js";
import "@/index.css";

const Toaster = lazy(() => import("@/components/ui/sonner.jsx").then((m) => ({ default: m.Toaster })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000, retry: (count, error) => !(error?.status >= 400 && error.status < 500) && count < 2 } /* 4xx (ex.: 404 de negócio alheio) é resposta final: não insiste */ },
});

trackVisualViewport();
trackScrolling();
applyBrand(); // valores das VITE_* já na primeira pintura
// Marca do servidor e textos do idioma ativo carregam antes da primeira tela (sem piscar).
const [defaultLocale] = await Promise.all([loadRemoteConfig(), i18nReady]);
await applyDefaultLocale(defaultLocale);

// Roteador de dados: só ele oferece useBlocker (confirmar antes de sair de uma tela com alterações não salvas).
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <ConfirmProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ConfirmProvider>
    ),
  },
]);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* Sem tema salvo, segue o sistema (prefers-color-scheme); o toggle grava no localStorage. */}
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="simple-crm-theme" disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
