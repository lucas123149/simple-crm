import { AlertCircle, CalendarSearch } from "lucide-react";
import i18n from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { DashboardFilters } from "@/components/dashboard/filters";
import { KpiCards, KpiSkeleton } from "@/components/dashboard/kpi-cards";
import { CampaignEmptyAction, Ranking } from "@/components/dashboard/rankings";
import { TrendCard } from "@/components/dashboard/trend-card";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { dashRange, dashboardUrlQuery, parseDashboard } from "@/lib/dashboard.js";
import { useDashboard } from "@/lib/dashboard-queries.js";
import { usePipelines, useUsers } from "@/lib/queries.js";
import { supervisorsOf } from "@/lib/team.js";

await Promise.all([i18n.loadNamespaces("dashboard"), i18n.loadNamespaces("relatorios")]); // o seletor de data usa o namespace relatorios

function Notice({ icon: Icon, title, text, action }) {
  return (
    <Empty className="flex-none rounded-xl border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Icon /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

const isEmptyPeriod = (d) =>
  Object.values(d.kpis).every((k) => Number(k.current) === 0 && Number(k.previous) === 0) && d.by_campaign.length === 0 && d.by_owner.every((r) => r.deals === 0 && r.won === 0);

export default function DashboardPage() {
  const { t, i18n: i18 } = useTranslation("dashboard");
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => parseDashboard(params), [params]);
  const pipelines = usePipelines().data ?? [];
  const teams = supervisorsOf(useUsers().data ?? []);
  const query = useDashboard(state);
  const data = query.data;

  const write = (patch) => setParams(new URLSearchParams(dashboardUrlQuery({ ...state, ...patch })), { replace: true });
  const fmtDate = (iso) => new Intl.DateTimeFormat(i18.resolvedLanguage).format(new Date(`${iso}T12:00:00`));
  const apiError = query.error?.status === 400 ? Object.values(query.error.data ?? {}).flat()[0] : null;

  let body;
  if (query.isError && !data) {
    body = apiError ? (
      <Notice icon={CalendarSearch} title={t("states.invalidTitle")} text={String(apiError)} action={<Button variant="outline" onClick={() => write(dashRange("last30"))}>{t("filters.clear")}</Button>} />
    ) : (
      <Notice icon={AlertCircle} title={t("states.errorTitle")} text={t("states.errorText")} action={<Button variant="outline" onClick={() => query.refetch()}>{t("states.retry")}</Button>} />
    );
  } else if (query.isPending) {
    body = (
      <>
        <KpiSkeleton />
        <Skeleton className="h-[340px] rounded-xl" />
        <div className="grid gap-3 @3xl:grid-cols-2">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
      </>
    );
  } else if (isEmptyPeriod(data)) {
    body = (
      <Notice
        icon={CalendarSearch}
        title={t("states.emptyTitle")}
        text={t("states.emptyText", { from: fmtDate(state.date_from), to: fmtDate(state.date_to) })}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => write(dashRange("last90"))}>{t("states.emptyAction")}</Button>
            <Button asChild variant="ghost"><Link to="/funil">{t("states.emptyAlt")}</Link></Button>
          </div>
        }
      />
    );
  } else {
    body = (
      <div className={`flex flex-col gap-4 transition-opacity ${query.isFetching ? "opacity-70" : ""}`} aria-busy={query.isFetching}>
        <KpiCards data={data} />
        <TrendCard data={data} metric={state.metric} onMetric={(metric) => write({ metric })} />
        <div className="grid items-start gap-4 @4xl:grid-cols-2">
          <Ranking kind="owner" rows={data.by_owner} state={state} hint={t("ranking.ownerHint")} />
          <Ranking kind="source" rows={data.by_source} state={state} />
        </div>
        <Ranking kind="campaign" rows={data.by_campaign} state={state} hint={data.by_campaign.length ? t("ranking.visitsNote") : undefined} emptyAction={<CampaignEmptyAction to="/configuracoes/campanhas" />} />
      </div>
    );
  }

  return (
    <div className="@container mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <DashboardFilters state={state} pipelines={pipelines} teams={teams} onChange={write} />
      {body}
    </div>
  );
}