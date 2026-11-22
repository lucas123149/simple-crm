import { KanbanSquare, Plus, Search, SearchX, X } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, Outlet, useNavigate, useParams } from "react-router";
import { MotionRoot } from "@/components/motion-root";
import { SavedViews } from "@/components/saved-views";
import { BoardSkeleton } from "@/components/funil/board-skeleton";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatNumber } from "@/lib/format.js";
import { filterDeals } from "@/lib/board.js";
import { boardQuery, parseBoardQuery } from "@/lib/saved-views.js";
import { useAuth } from "@/lib/auth.jsx";
import { useDeals, usePipelines, useTags } from "@/lib/queries.js";

// O kanban (e o dnd-kit) só baixa quando a tela do funil abre.
const Board = lazy(() => import("@/components/funil/board.jsx"));

const LAST_PIPELINE_KEY = "simple-crm-pipeline";
const ALL_TAGS = "__all";

function NoPipelines() {
  const { t } = useTranslation("funil");
  return (
    <Empty className="w-full max-w-md flex-none self-center">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <KanbanSquare />
        </EmptyMedia>
        <EmptyTitle>{t("noPipelines.title")}</EmptyTitle>
        <EmptyDescription>{t("noPipelines.description")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** /funil -> abre o último funil usado (ou o primeiro). */
export function FunilIndex() {
  const { data: pipelines, isPending } = usePipelines();
  if (isPending) return <BoardSkeleton />;
  if (!pipelines?.length) return <NoPipelines />;
  const saved = Number(localStorage.getItem(LAST_PIPELINE_KEY));
  const target = pipelines.find((p) => p.id === saved) ?? pipelines[0];
  return <Navigate to={`/funil/${target.id}`} replace />;
}

export function FunilPage() {
  const { t } = useTranslation("funil");
  const { pipelineId } = useParams();
  const navigate = useNavigate();
  const { me } = useAuth();
  const canEdit = !!me.roles.seller;
  const pipelinesQuery = usePipelines();
  const dealsQuery = useDeals(pipelineId);
  const tagsQuery = useTags();
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");

  const pipeline = pipelinesQuery.data?.find((p) => String(p.id) === pipelineId);
  useEffect(() => {
    if (pipeline) localStorage.setItem(LAST_PIPELINE_KEY, String(pipeline.id));
  }, [pipeline]);

  const allDeals = dealsQuery.data?.deals;
  const deals = useMemo(() => (allDeals ? filterDeals(allDeals, { search, tag }) : []), [allDeals, search, tag]);
  const tagColors = useMemo(() => Object.fromEntries((tagsQuery.data ?? []).map((x) => [x.name, x.color])), [tagsQuery.data]);
  const filtered = !!(search || tag);

  // `focus` = chave do campo do formulário a destacar ao abrir (ex.: o obrigatório que faltou).
  const openDeal = (id, tab, focus) => {
    const query = new URLSearchParams();
    if (tab) query.set("tab", tab);
    if (focus) query.set("focus", focus);
    navigate(`/funil/${pipelineId}/negocios/${id}${query.size ? `?${query}` : ""}`);
  };
  const createDeal = (stage) => navigate(`/funil/${pipelineId}/negocios/novo${stage ? `?stage=${stage}` : ""}`);

  if (pipelinesQuery.isPending) return <BoardSkeleton />;
  if (!pipelinesQuery.data?.length) return <NoPipelines />;
  if (!pipeline) return <Navigate to="/funil" replace />;

  const everyDealCount = allDeals?.length ?? 0;
  const boardEmpty = dealsQuery.isSuccess && everyDealCount === 0;

  return (
    <MotionRoot>
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={pipelineId} onValueChange={(id) => navigate(`/funil/${id}`)}>
          <SelectTrigger className="w-44" aria-label={t("toolbar.pipeline")} data-tour="pipeline">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {pipelinesQuery.data.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        <InputGroup className="w-full sm:w-72" data-tour="search">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput type="search" className="[&::-webkit-search-cancel-button]:hidden" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("toolbar.search")} aria-label={t("toolbar.search")} />
          {search && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label={t("toolbar.clearSearch")} onClick={() => setSearch("")}>
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>

        {!!tagsQuery.data?.length && (
          <Select value={tag || ALL_TAGS} onValueChange={(v) => setTag(v === ALL_TAGS ? "" : v)}>
            <SelectTrigger className="w-40" aria-label={t("toolbar.tagFilter")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value={ALL_TAGS}>{t("toolbar.allTags")}</SelectItem>
                {tagsQuery.data.map((x) => (
                  <SelectItem key={x.id} value={x.name}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}

        {canEdit && (
          <Button className="ml-auto" onClick={() => createDeal()} data-tour="new-deal">
            <Plus data-icon="inline-start" />
            {t("toolbar.newDeal")}
          </Button>
        )}
      </div>

      <SavedViews
        scope="board"
        query={boardQuery({ pipeline: pipelineId, tag, search })}
        hasFilters={filtered}
        onApply={(query) => {
          const view = parseBoardQuery(query);
          setSearch(view.search);
          setTag(view.tag);
          if (view.pipeline && view.pipeline !== pipelineId) navigate(`/funil/${view.pipeline}`);
        }}
        onClear={() => {
          setSearch("");
          setTag("");
        }}
      />

      {dealsQuery.isError && (
        <Empty className="w-full max-w-md flex-none self-center">
          <EmptyHeader>
            <EmptyTitle>{t("board.loadError")}</EmptyTitle>
            <EmptyDescription>{dealsQuery.error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => dealsQuery.refetch()}>{t("board.retry")}</Button>
          </EmptyContent>
        </Empty>
      )}

      {dealsQuery.isPending && <BoardSkeleton />}

      {boardEmpty && (
        <Empty className="w-full max-w-md flex-none self-center rounded-xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <KanbanSquare />
            </EmptyMedia>
            <EmptyTitle>{t("board.emptyBoard.title")}</EmptyTitle>
            <EmptyDescription>{canEdit ? t("board.emptyBoard.description") : t("board.emptyBoard.readOnly")}</EmptyDescription>
          </EmptyHeader>
          {canEdit && (
            <EmptyContent>
              <Button asChild>
                <Link to={`/funil/${pipelineId}/negocios/novo`}>
                  <Plus data-icon="inline-start" />
                  {t("toolbar.newDeal")}
                </Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      )}

      {dealsQuery.isSuccess && !boardEmpty && (
        <>
          {filtered && deals.length === 0 && (
            <Empty className="w-full max-w-md flex-none self-center">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX />
                </EmptyMedia>
                <EmptyTitle>{t("toolbar.noResults.title")}</EmptyTitle>
                <EmptyDescription>{t("toolbar.noResults.description")}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setTag("");
                  }}
                >
                  {t("toolbar.clearFilters")}
                </Button>
              </EmptyContent>
            </Empty>
          )}
          {!(filtered && deals.length === 0) && (
            <>
              {dealsQuery.data.total > everyDealCount && (
                <p className="text-xs text-muted-foreground">{t("board.truncated", { shown: formatNumber(everyDealCount), total: formatNumber(dealsQuery.data.total) })}</p>
              )}
              <Suspense fallback={<BoardSkeleton />}>
                <Board pipeline={pipeline} deals={deals} tagColors={tagColors} canMove={canEdit} onOpenDeal={openDeal} onCreate={createDeal} />
              </Suspense>
            </>
          )}
        </>
      )}

      <Outlet context={{ pipeline, canEdit, tagColors }} />
    </div>
    </MotionRoot>
  );
}
