// Consultas e ações das Configurações (somente Configurador). Etapas e campos do formulário
// vêm dentro de ["pipelines"], então toda mudança neles atualiza esse cache (e o kanban junto).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { applyOrder, deliveryQuery, reorderPatches } from "@/lib/config.js";
import { qk } from "@/lib/queries.js";

/** @typedef {import("@/lib/types.js").Pipeline} Pipeline */

export const cqk = {
  webhooks: ["webhooks"],
  deliveries: (filters) => ["deliveries", filters],
  email: ["settings", "email"],
};

const json = (method, body) => ({ method, body });

/** Cria (sem `id`) ou edita (PATCH) um recurso e atualiza os caches indicados. */
function useSave(path, keys) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) => api(id ? `${path}${id}/` : path, json(id ? "PATCH" : "POST", body)),
    onSuccess: () => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
  });
}

function useRemove(path, keys) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api(`${path}${id}/`, { method: "DELETE" }),
    onSuccess: () => keys.forEach((queryKey) => queryClient.invalidateQueries({ queryKey })),
  });
}

// Nome e cor de tags/etapas aparecem nos cards do kanban.
const BOARD = [["deals"], ["deal"]];

export const useSavePipeline = () => useSave("/pipelines/", [qk.pipelines]);
export const useDeletePipeline = () => useRemove("/pipelines/", [qk.pipelines, ["deals"]]);
export const useSaveStage = () => useSave("/stages/", [qk.pipelines, ...BOARD]);
export const useDeleteStage = () => useRemove("/stages/", [qk.pipelines]);
export const useSaveFormField = () => useSave("/form-fields/", [qk.pipelines]);
export const useDeleteFormField = () => useRemove("/form-fields/", [qk.pipelines]);
export const useSaveTag = () => useSave("/tags/", [qk.tags, ...BOARD]);
export const useDeleteTag = () => useRemove("/tags/", [qk.tags, ...BOARD]);
export const useSaveSource = () => useSave("/sources/", [qk.sources]);
export const useDeleteSource = () => useRemove("/sources/", [qk.sources]);
// Contadores e a campanha do card mudam junto com o cadastro.
export const useSaveCampaign = () => useSave("/campaigns/", [qk.campaigns, ["dashboard"], ...BOARD]);
export const useDeleteCampaign = () => useRemove("/campaigns/", [qk.campaigns, ["dashboard"], ...BOARD]);
// Supervisor é só organização: muda as opções do filtro `team` (relatório e painel) e o /me/ de quem foi alterado.
export const useSaveSupervisor = () => useSave("/users/", [qk.users, ["me"], ["report"], ["dashboard"]]);
export const useSaveWebhook = () => useSave("/webhooks/", [cqk.webhooks]);
export const useDeleteWebhook = () => useRemove("/webhooks/", [cqk.webhooks, ["deliveries"]]);

/**
 * Reordenar etapas ou campos: a lista muda na hora e cada item que mudou de posição leva
 * um PATCH de `order`. Se algum falhar, volta ao que estava (rollback) e recarrega.
 * @param {"stages"|"form_fields"} kind
 */
export function useReorder(kind) {
  const queryClient = useQueryClient();
  const path = kind === "stages" ? "/stages/" : "/form-fields/";
  return useMutation({
    mutationFn: async ({ patches }) => {
      const results = await Promise.allSettled(patches.map((p) => api(`${path}${p.id}/`, json("PATCH", { order: p.order }))));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) throw failed.reason;
    },
    onMutate: async ({ pipelineId, orderedIds }) => {
      await queryClient.cancelQueries({ queryKey: qk.pipelines });
      const previous = queryClient.getQueryData(qk.pipelines);
      queryClient.setQueryData(qk.pipelines, (list) => list?.map((p) => (p.id === pipelineId ? { ...p, [kind]: applyOrder(p[kind], orderedIds) } : p)));
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(qk.pipelines, context.previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: qk.pipelines });
      queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
  });
}

/** Monta os PATCH de uma nova ordem a partir da lista atual. */
export const patchesFor = (items, orderedIds) => reorderPatches(items, orderedIds);

export const useWebhooks = () => useQuery({ queryKey: cqk.webhooks, queryFn: () => api("/webhooks/").then((d) => d.results) });

/** Entregas recentes; atualiza sozinho a cada 15 s para acompanhar pendentes. */
export const useDeliveries = (filters) =>
  useQuery({
    queryKey: cqk.deliveries(filters),
    queryFn: () => api(`/webhook-deliveries/${deliveryQuery(filters) ? `?${deliveryQuery(filters)}` : ""}`),
    refetchInterval: 15_000,
  });

export function useResend() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api(`/webhook-deliveries/${id}/resend/`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deliveries"] }),
  });
}

export const useEmailSettings = () => useQuery({ queryKey: cqk.email, queryFn: () => api("/settings/email/") });

export function useSaveEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api("/settings/email/", json("PUT", body)),
    onSuccess: (saved) => queryClient.setQueryData(cqk.email, saved),
  });
}

/** Envia o e-mail de teste com a configuração SALVA. 400 traz `{ok:false, code, detail}` em `error.data`. */
export const useTestEmail = () => useMutation({ mutationFn: (to) => api("/settings/email/test/", json("POST", { to })) });
