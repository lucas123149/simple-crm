import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { applyViewOrder, positionPatches } from "@/lib/saved-views.js";

const key = (scope) => ["saved-views", scope];

/** Filtros salvos do próprio usuário (lista sem paginação, já na ordem). */
export const useSavedViews = (scope) => useQuery({ queryKey: key(scope), queryFn: () => api(`/me/saved-views/?scope=${scope}`), staleTime: 5 * 60_000 });

export function useCreateView(scope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, query, position }) => api("/me/saved-views/", { method: "POST", body: { name, scope, query, position } }),
    onSuccess: (view) => queryClient.setQueryData(key(scope), (list) => [...(list ?? []), view]),
  });
}

export function useRenameView(scope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }) => api(`/me/saved-views/${id}/`, { method: "PATCH", body: { name } }),
    onSuccess: (view) => queryClient.setQueryData(key(scope), (list) => (list ?? []).map((v) => (v.id === view.id ? view : v))),
  });
}

export function useDeleteView(scope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api(`/me/saved-views/${id}/`, { method: "DELETE" }),
    onSuccess: (_data, id) => queryClient.setQueryData(key(scope), (list) => (list ?? []).filter((v) => v.id !== id)),
  });
}

/** Reordenar: a lista muda na hora; se algum PATCH falhar, volta ao que estava. */
export function useReorderViews(scope) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ patches }) => {
      const results = await Promise.allSettled(patches.map((p) => api(`/me/saved-views/${p.id}/`, { method: "PATCH", body: { position: p.position } })));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    },
    onMutate: async ({ orderedIds }) => {
      await queryClient.cancelQueries({ queryKey: key(scope) });
      const previous = queryClient.getQueryData(key(scope));
      queryClient.setQueryData(key(scope), (list) => (list ? applyViewOrder(list, orderedIds) : list));
      return { previous };
    },
    onError: (_e, _vars, context) => context && queryClient.setQueryData(key(scope), context.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(scope) }),
  });
}

export { positionPatches };