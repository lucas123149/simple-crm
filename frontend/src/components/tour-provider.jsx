import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { useSidebar } from "@/components/ui/sidebar";
import { setTourSeen } from "@/lib/api.js";
import { ME_KEY, useAuth } from "@/lib/auth.jsx";
import { buildSteps, tourSelector } from "@/lib/tour-steps.js";

const TourContext = createContext({ start: () => {} });
export const useTour = () => useContext(TourContext);

const BOARD = /^\/funil\/\d+\/?$/;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(selector, timeout) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (document.querySelector(selector)) return true;
    await wait(100);
  }
  return !!document.querySelector(selector);
}

/**
 * Tour guiado. Abre sozinho no primeiro acesso (`me.tour_seen === false`) e sob demanda pelo
 * menu do usuário. Ao concluir ou pular grava `tour_seen: true`. O driver.js só é baixado aqui.
 */
export function TourProvider({ children }) {
  const { me } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const live = useRef({});
  live.current = { me, isMobile, pathname };
  const running = useRef(false);
  const autoTried = useRef(false);

  const start = useCallback(
    async ({ manual = false } = {}) => {
      if (running.current) return;
      running.current = true;
      try {
        const origin = live.current.pathname + window.location.search; // supervisor começa no Painel: o tour passa pelo funil e devolve
        setOpenMobile(false);
        if (!BOARD.test(live.current.pathname)) navigate("/funil");
        await wait(manual ? 350 : 0);
        if (!(await waitFor(tourSelector("pipeline"), 6000))) return void (running.current = false);
        await waitFor(tourSelector("card"), 2500);
        const { me: current, isMobile: mobile } = live.current;
        const steps = buildSteps({ roles: current.roles, mobile, has: (selector) => !!document.querySelector(selector) });
        if (!steps.length) return void (running.current = false);
        const alreadySeen = current.tour_seen === true;
        const { runTour } = await import("@/lib/tour-runner.js");
        await runTour({
          steps,
          onDestroyed: () => {
            running.current = false;
            if (!manual && origin !== live.current.pathname + window.location.search) navigate(origin);
            if (alreadySeen) return;
            setTourSeen(true)
              .then((updated) => queryClient.setQueryData(ME_KEY, updated))
              .catch(() => {});
          },
        });
      } catch {
        running.current = false;
      }
    },
    [navigate, queryClient, setOpenMobile],
  );

  useEffect(() => {
    if (!me || me.tour_seen !== false) return;
    const id = setTimeout(() => {
      if (autoTried.current) return;
      autoTried.current = true;
      start();
    }, 900);
    return () => clearTimeout(id);
  }, [me, start]);

  const value = useMemo(() => ({ start }), [start]);
  return <TourContext value={value}>{children}</TourContext>;
}
