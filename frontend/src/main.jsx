import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "@/App.jsx";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth.jsx";
import "@/index.css";

const loadMotionFeatures = () => import("@/lib/motion-features.js").then((m) => m.default);
const Toaster = lazy(() => import("@/components/ui/sonner.jsx").then((m) => ({ default: m.Toaster })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000 } },
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* Sem tema salvo, segue o sistema (prefers-color-scheme); o toggle grava no localStorage. */}
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="simple-crm-theme" disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        {/* LazyMotion + `m`: só os recursos de animação de DOM entram no bundle. reducedMotion="user" respeita o sistema. */}
        <MotionConfig reducedMotion="user">
          <LazyMotion features={loadMotionFeatures} strict>
            <TooltipProvider delayDuration={200}>
              <BrowserRouter>
                <AuthProvider>
                  <App />
                </AuthProvider>
              </BrowserRouter>
              <Suspense fallback={null}>
                <Toaster position="top-center" />
              </Suspense>
            </TooltipProvider>
          </LazyMotion>
        </MotionConfig>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
