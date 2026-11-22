import { AlertCircle, BarChart3, SearchX } from "lucide-react";
import i18n from "i18next";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { SavedViews } from "@/components/saved-views";
import { ReportFilters } from "@/components/relatorios/filters";
import { ReportTable } from "@/components/relatorios/report-table";
import { StatusBreakdown } from "@/components/relatorios/status-breakdown";
import { ReportTotals } from "@/components/relatorios/totals";
import { ExportSelected } from "@/components/relatorios/export-selected";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useReport } from "@/lib/report-queries.js";
import { DEFAULT_PAGE_SIZE, FILTER_KEYS, DEFAULT_ORDERING, countActive, filterQuery, orderingParam, parseReport } from "@/lib/reports.js";
import { useCampaigns, usePipelines, useSources, useTags, useUsers } from "@/lib/queries.js";
import { supervisorsOf } from "@/lib/team.js";
import { MAX_SELECTED, toggleId, togglePage } from "@/lib/selection.js";

await i18n.loadNamespaces("relatorios"); // chunk de traduções só baixa com esta tela

function Notice({ icon: Icon, title, text, action }) {
  return (
    <Empty className="flex-none rounded-xl border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

export default function RelatoriosPage() {
  const { t } = useTranslation("relatorios");
  const [params, setParams] = useSearchParams();
  const { filters, ordering, page, pageSize } = useMemo(() => parseReport(params), [params]);
  const pipelines = usePipelines().data ?? [];
  const tags = useTags().data ?? [];
  const sources = useSources().data ?? [];
  const campaigns = useCampaigns().data ?? [];
  const teams = supervisorsOf(useUsers().data ?? []);
  const tagColors = useMemo(() => Object.fromEntries(tags.map((x) => [x.name, x.color])), [tags]);
  const report = useReport(filters, page, pageSize, ordering);
  const data = report.data;

  const [selected, setSelected] = useState(() => new Set());
  const limitHit = () => toast.warning(t("select.limit", { max: MAX_SELECTED }));
  const toggleRow = (id) => {
    const { next, limited } = toggleId(selected, id);
    setSelected(next);
    if (limited) limitHit();
  };
  const togglePageRows = (on) => {
    const { next, limited } = togglePage(selected, data?.results.map((d) => d.id) ?? [], on);
    setSelected(next);
    if (limited) limitHit();
  };

  const write = (nextFilters, nextPage = 1, nextSize = pageSize, nextOrdering = ordering) => {
    // outro filtro = outra lista: a seleção anterior não vale mais (trocar de página ou ordem mantém)
    if (selected.size && filterQuery(nextFilters) !== filterQuery(filters)) setSelected(new Set());
    setParams(
      new URLSearchParams(filterQuery(nextFilters, { ordering: orderingParam(nextOrdering), page: nextPage > 1 ? nextPage : "", page_size: nextSize === DEFAULT_PAGE_SIZE ? "" : nextSize })),
      { replace: true },
    );
  };
  const change = (patch) => write({ ...filters, ...patch });
  const clear = () => write(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])));
  useEffect(() => {
    if (!report.isError) return;
    const apiMessage = report.error?.status === 400 ? report.error.data?.ordering?.[0] : null;
    if (apiMessage) {
      toast.error(apiMessage); // ordenação recusada pela API: volta à padrão
      write(filters, 1, pageSize, "");
    } else if (page > 1) write(filters); // página que deixou de existir: volta à primeira
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report.isError]);
  const hasFilters = countActive(filters) > 0 || !!filters.date_field;

  return (
    <div className="@container mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <SavedViews
        scope="report"
        query={filterQuery(filters, { ordering: orderingParam(ordering) })}
        hasFilters={hasFilters}
        onApply={(query) => {
          const view = parseReport(new URLSearchParams(query));
          write(view.filters, 1, pageSize, view.ordering);
        }}
        onClear={clear}
      />
      <ReportFilters filters={filters} ordering={ordering} pipelines={pipelines} tags={tags} sources={sources} campaigns={campaigns} teams={teams} onChange={change} onClear={clear} />

      {report.isError && !data ? (
        <Notice icon={AlertCircle} title={t("states.errorTitle")} text={t("states.errorText")} action={<Button variant="outline" onClick={() => report.refetch()}>{t("states.retry")}</Button>} />
      ) : (
        <>
          <ReportTotals data={data} loading={report.isPending} fetching={report.isFetching} />
          <StatusBreakdown filters={filters} />
          <ExportSelected selected={selected} filters={filters} ordering={ordering} onClear={() => setSelected(new Set())} />
          {report.isPending ? (
            <div className="flex flex-col gap-2" role="status" aria-label={t("states.loading")}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : data.count === 0 ? (
            <Notice icon={hasFilters ? SearchX : BarChart3} title={hasFilters ? t("states.emptyFilteredTitle") : t("states.emptyTitle")} text={hasFilters ? t("states.emptyFilteredText") : t("states.emptyText")} action={hasFilters ? <Button variant="outline" onClick={clear}>{t("filters.clear")}</Button> : undefined} />
          ) : (
            <ReportTable
              rows={data.results}
              count={data.count}
              page={page}
              pageSize={pageSize}
              onPage={(p) => write(filters, p)}
              onPageSize={(s) => write(filters, 1, s)}
              ordering={ordering || DEFAULT_ORDERING}
              onOrdering={(o) => write(filters, 1, pageSize, o)}
              pipelines={pipelines}
              tagColors={tagColors}
              fetching={report.isFetching}
              selected={selected}
              onToggle={toggleRow}
              onTogglePage={togglePageRows}
            />
          )}
        </>
      )}
    </div>
  );
}
