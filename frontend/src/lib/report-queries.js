import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { STATUSES, filterQuery, reportQuery } from "@/lib/reports.js";

const fetchReport = (qs) => api(`/reports/deals/${qs ? `?${qs}` : ""}`);

/** Página do relatório + totais. Mantém a página anterior na tela enquanto a próxima carrega. */
export const useReport = (filters, page, pageSize, ordering) => {
  const qs = reportQuery(filters, page, pageSize, ordering);
  return useQuery({ queryKey: ["report", qs], queryFn: () => fetchReport(qs), placeholderData: keepPreviousData });
};

/** Contagem e valor por status, com os demais filtros (o filtro de status não vale aqui). */
export function useStatusBreakdown(filters) {
  const results = useQueries({
    queries: STATUSES.map((status) => {
      const qs = filterQuery({ ...filters, status }, { page_size: 1 });
      return { queryKey: ["report-status", qs], queryFn: () => fetchReport(qs), placeholderData: keepPreviousData };
    }),
  });
  return {
    isPending: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    rows: STATUSES.map((status, i) => ({ status, count: results[i].data?.count ?? 0, value: Number(results[i].data?.totals?.value ?? 0) })),
  };
}
