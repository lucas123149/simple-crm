import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";

const KEY = ["me", "token"];

/**
 * Estado do token de API. O GET devolve a chave inteira, mas aqui só guardamos "existe" e os 4
 * últimos caracteres: o valor completo nunca fica no cache.
 */
export const useApiToken = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => api("/me/token/").then((d) => ({ active: !!d.key, last4: d.key ? d.key.slice(-4) : "" })),
  });

/** Gera um token novo (o anterior deixa de valer). A chave completa só existe no retorno da mutação. */
export function useCreateToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api("/me/token/", { method: "POST" }),
    onSuccess: (d) => queryClient.setQueryData(KEY, { active: true, last4: d.key.slice(-4) }),
  });
}

export function useRevokeToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api("/me/token/", { method: "DELETE" }),
    onSuccess: () => queryClient.setQueryData(KEY, { active: false, last4: "" }),
  });
}
