// Consultas e ações do funil (TanStack Query). Cada ação atualiza os caches na hora
// (kanban e modal), então a interface responde sem esperar a API.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { optimisticNote } from "@/lib/notes.js";

/** @typedef {import("@/lib/types.js").Deal} Deal */
/** @typedef {import("@/lib/types.js").Pipeline} Pipeline */
/** @typedef {import("@/lib/types.js").Activity} Activity */

export const qk = {
  pipelines: ["pipelines"],
  deals: (pipelineId) => ["deals", String(pipelineId)],
  deal: (id) => ["deal", String(id)],
  activities: (id) => ["activities", String(id)],
  notes: (id) => ["notes", String(id)],
  users: ["users"],
  tags: ["tags"],
  sources: ["sources"],
  campaigns: ["campaigns"],
  contacts: (search) => ["contacts", search],
};

const results = (path) => api(path).then((data) => data.results);
const HOUR = 60 * 60_000;

/** @returns {import("@tanstack/react-query").UseQueryResult<Pipeline[]>} */
export const usePipelines = () => useQuery({ queryKey: qk.pipelines, queryFn: () => results("/pipelines/"), staleTime: 5 * 60_000 });
export const useUsers = () => useQuery({ queryKey: qk.users, queryFn: () => results("/users/"), staleTime: HOUR });
export const useTags = () => useQuery({ queryKey: qk.tags, queryFn: () => results("/tags/"), staleTime: 5 * 60_000 });
/** Campanhas (qualquer papel logado lê; o modal liga uma ao negócio). */
export const useCampaigns = () => useQuery({ queryKey: qk.campaigns, queryFn: () => results("/campaigns/?page_size=200"), staleTime: 5 * 60_000 });
export const useSources = () => useQuery({ queryKey: qk.sources, queryFn: () => results("/sources/"), staleTime: 5 * 60_000 });

/** Negócios em andamento do funil (o kanban agrupa por `stage`). */
export const useDeals = (pipelineId) =>
  useQuery({
    queryKey: qk.deals(pipelineId),
    enabled: !!pipelineId,
    queryFn: async () => {
      const data = await api(`/deals/?pipeline=${pipelineId}&status=open&page_size=500`);
      return { pipelineId: String(pipelineId), deals: /** @type {Deal[]} */ (data.results), total: data.count };
    },
  });

function findCachedDeal(queryClient, id) {
  for (const [, data] of queryClient.getQueriesData({ queryKey: ["deals"] })) {
    const found = data?.deals?.find((d) => String(d.id) === String(id));
    if (found) return found;
  }
  return undefined;
}

/** Detalhe do negócio; abre instantâneo com o card que já está no kanban. */
export function useDeal(id) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: qk.deal(id),
    enabled: !!id && id !== "novo",
    queryFn: () => api(`/deals/${id}/`),
    placeholderData: () => findCachedDeal(queryClient, id),
  });
}

export const useActivities = (dealId) =>
  useQuery({
    queryKey: qk.activities(dealId),
    enabled: !!dealId && dealId !== "novo",
    queryFn: () => results(`/activities/?deal=${dealId}`),
  });

export function useContacts(search) {
  return useQuery({
    queryKey: qk.contacts(search),
    queryFn: () => results(`/contacts/?search=${encodeURIComponent(search)}`),
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });
}

/** Troca um negócio nos caches (lista aberta e detalhe); fora de "em andamento" sai do kanban. */
export function applyDeal(queryClient, deal) {
  queryClient.setQueryData(qk.deal(deal.id), deal);
  queryClient.setQueriesData({ queryKey: ["deals"] }, (old) => {
    if (!old?.deals) return old;
    const rest = old.deals.filter((d) => d.id !== deal.id);
    const inThisPipeline = String(deal.pipeline) === old.pipelineId;
    return deal.status === "open" && inThisPipeline ? { ...old, deals: [deal, ...rest] } : { ...old, deals: rest };
  });
}

function snapshotDeals(queryClient) {
  return queryClient.getQueriesData({ queryKey: ["deals"] });
}
function restoreDeals(queryClient, snapshot) {
  for (const [key, data] of snapshot) queryClient.setQueryData(key, data);
}

/** Mover de etapa: otimista, com volta automática se a API recusar (ex.: formulário incompleto). */
export function useMoveDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, stage }) => api(`/deals/${id}/move/`, { method: "POST", body: { stage } }),
    onMutate: async ({ id, stage }) => {
      await queryClient.cancelQueries({ queryKey: ["deals"] });
      const snapshot = snapshotDeals(queryClient);
      queryClient.setQueriesData({ queryKey: ["deals"] }, (old) =>
        old?.deals ? { ...old, deals: old.deals.map((d) => (d.id === id ? { ...d, stage } : d)) } : old,
      );
      return { snapshot };
    },
    onError: (_error, _vars, context) => context && restoreDeals(queryClient, context.snapshot),
    onSuccess: (deal) => {
      if (deal?.id) applyDeal(queryClient, deal);
    },
    onSettled: (_data, _error, { id }) => {
      queryClient.invalidateQueries({ queryKey: qk.activities(id) });
      queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
  });
}

export function useSaveDeal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) => (id ? api(`/deals/${id}/`, { method: "PATCH", body }) : api("/deals/", { method: "POST", body })),
    onSuccess: (deal) => {
      applyDeal(queryClient, deal);
      queryClient.invalidateQueries({ queryKey: qk.tags });
      queryClient.invalidateQueries({ queryKey: qk.sources });
      queryClient.invalidateQueries({ queryKey: qk.activities(deal.id) });
    },
  });
}

/** Ganhar, perder (`{reason}`) ou reabrir. */
export function useDealStatus(kind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }) => api(`/deals/${id}/${kind}/`, { method: "POST", body }),
    onSuccess: (deal, { id }) => {
      if (deal?.id) applyDeal(queryClient, deal);
      queryClient.invalidateQueries({ queryKey: qk.activities(id) });
      queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
  });
}

// Anotações: a lista muda na hora (otimista) e volta ao que estava se a API recusar.
export const useNotes = (dealId) =>
  useQuery({ queryKey: qk.notes(dealId), enabled: !!dealId && dealId !== "novo", queryFn: () => api(`/deals/${dealId}/notes/`) });

export function useAddNote(dealId, me) {
  const queryClient = useQueryClient();
  const key = qk.notes(dealId);
  return useMutation({
    mutationFn: (text) => api(`/deals/${dealId}/notes/`, { method: "POST", body: { text } }),
    onMutate: async (text) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      const temp = optimisticNote(text, me);
      queryClient.setQueryData(key, (list) => [temp, ...(list ?? [])]);
      return { previous };
    },
    onError: (_e, _text, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: qk.activities(dealId) });
    },
  });
}

export function useDeleteNote(dealId) {
  const queryClient = useQueryClient();
  const key = qk.notes(dealId);
  return useMutation({
    mutationFn: (noteId) => api(`/deals/${dealId}/notes/${noteId}/`, { method: "DELETE" }),
    onMutate: async (noteId) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (list) => (list ?? []).filter((n) => n.id !== noteId));
      return { previous };
    },
    onError: (_e, _id, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: qk.activities(dealId) });
    },
  });
}