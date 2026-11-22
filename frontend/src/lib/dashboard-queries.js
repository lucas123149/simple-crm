import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { dashboardQuery } from "@/lib/dashboard.js";

/** Painel do período (GET /dashboard/). Mantém o anterior na tela enquanto o novo carrega. */
export const useDashboard = (state) => {
  const qs = dashboardQuery(state);
  return useQuery({ queryKey: ["dashboard", qs], queryFn: () => api(`/dashboard/?${qs}`), placeholderData: keepPreviousData });
};