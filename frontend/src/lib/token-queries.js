import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";

const KEY = ["me", "token"];

/**
 * Estado do token de API. O GET só devolve `{exists, last4, created}` (a chave inteira nunca volta);
 * a chave completa existe apenas na resposta do POST.
 */
export const useApiToken = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => api("/me/token/").then((d) => ({ active: !!d.exists, last4: d.last4 ?? "", created: d.created ?? null })),
  });

/** Gera um token novo (o anterior deixa de valer). A chave completa só existe no retorno da mutação. */
export function useCreateToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api("/me/token/", { method: "POST" }),
    onSuccess: (d) => queryClient.setQueryData(KEY, { active: true, last4: d.last4 ?? d.key.slice(-4), created: d.created ?? null }),
  });
}

export function useRevokeToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api("/me/token/", { method: "DELETE" }),
    onSuccess: () => queryClient.setQueryData(KEY, { active: false, last4: "", created: null }),
  });
}
