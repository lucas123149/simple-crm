import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TagChip } from "@/components/funil/deal-card";
import { StatusBadge } from "@/components/relatorios/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format.js";
import { DEFAULT_ORDERING, PAGE_SIZES } from "@/lib/reports.js";
import { pageState } from "@/lib/selection.js";
import { cn } from "@/lib/utils";

const shortDate = (iso) => (iso ? new Intl.DateTimeFormat(undefined, { dateStyle: "short" }).format(new Date(iso)) : "—");
/** Coluna -> campo de `ordering` da API, e o sentido do primeiro clique. */
const ORDER = {
  title: { field: "title", first: "asc" },
  status: { field: "status", first: "asc" },
  value: { field: "value", first: "-" },
  recurring: { field: "recurring_value", first: "-" },
  created: { field: "created_at", first: "-" },
  closed: { field: "closed_at", first: "-" },
};
const columnOf = (ordering) => Object.keys(ORDER).find((id) => ORDER[id].field === ordering.replace(/^-/, ""));
/** asc -> desc -> (volta ao padrão); coluna nova começa pelo sentido natural dela. */
function nextOrdering(id, ordering) {
  const { field, first } = ORDER[id];
  const asc = field;
  const desc = `-${field}`;
  const firstValue = first === "-" ? desc : asc;
  const secondValue = first === "-" ? asc : desc;
  if (columnOf(ordering) !== id) return firstValue;
  if (ordering === firstValue) return secondValue;
  return DEFAULT_ORDERING;
}
const dealPath = (d) => `/funil/${d.pipeline}/negocios/${d.id}`;

function Tags({ names, colors, max = 2 }) {
  if (!names?.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {names.slice(0, max).map((n) => (
        <TagChip key={n} name={n} color={colors[n]} className="max-w-28" />
      ))}
      {names.length > max && <span className="text-xs text-muted-foreground" title={names.slice(max).join(", ")}>+{names.length - max}</span>}
    </div>
  );
}

/**
 * Tabela com TanStack Table. Paginação e ordenação são do servidor (`ordering` vale em todas as
 * páginas e também no CSV). Em telas estreitas, vira lista de cartões com um seletor de ordem.
 */
export function ReportTable({ rows, count, page, pageSize, onPage, onPageSize, ordering, onOrdering, pipelines, tagColors, fetching, selected, onToggle, onTogglePage }) {
  const { t } = useTranslation("relatorios");
  const stageLabel = useMemo(() => {
    const map = new Map();
    for (const p of pipelines) for (const s of p.stages) map.set(s.id, `${p.name} / ${s.name}`);
    return (d) => map.get(d.stage) ?? "—";
  }, [pipelines]);

  const columns = useMemo(
    () => [
      { id: "title", header: t("columns.deal"), accessorFn: (d) => d.title, cell: ({ row: { original: d } }) => (
        <div className="min-w-0 max-w-xs">
          <Link to={dealPath(d)} className="block truncate font-medium text-primary underline-offset-4 hover:underline coarse:-my-3 coarse:py-3" title={d.title}>{d.title}</Link>
          {d.contact_name && <span className="block truncate text-xs text-muted-foreground" title={d.contact_name}>{d.contact_name}</span>}
        </div>
      ) },
      { id: "stage", meta: { w: "w-28" }, header: t("columns.stage"), enableSorting: false, accessorFn: (d) => stageLabel(d), cell: ({ getValue }) => <span className="block truncate" title={getValue()}>{getValue()}</span> },
      { id: "status", meta: { w: "w-36" }, header: t("columns.status"), accessorKey: "status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
      { id: "source", meta: { w: "w-20" }, header: t("columns.source"), enableSorting: false, accessorFn: (d) => d.source || "", cell: ({ getValue }) => <span className="block truncate" title={getValue()}>{getValue() || "—"}</span> },
      { id: "tags", meta: { w: "w-32" }, header: t("columns.tags"), accessorFn: (d) => d.tags, enableSorting: false, cell: ({ getValue }) => <Tags names={getValue()} colors={tagColors} /> },
      { id: "value", header: t("columns.value"), accessorFn: (d) => Number(d.value), meta: { align: "right", w: "w-24" }, cell: ({ getValue }) => formatMoney(getValue()) },
      { id: "recurring", header: t("columns.recurring"), accessorFn: (d) => Number(d.recurring_value), meta: { align: "right", w: "w-24" }, cell: ({ getValue }) => formatMoney(getValue()) },
      { id: "created", meta: { w: "w-24" }, header: t("columns.created"), accessorFn: (d) => d.created_at, cell: ({ getValue }) => <span className="whitespace-nowrap" title={formatDateTime(getValue())}>{shortDate(getValue())}</span> },
      { id: "closed", meta: { w: "w-24", hide: "hidden @5xl:table-cell" }, header: t("columns.closed"), accessorFn: (d) => d.closed_at ?? "", cell: ({ getValue }) => <span className="whitespace-nowrap">{shortDate(getValue() || null)}</span> },
    ],
    [t, stageLabel, tagColors],
  );

  const activeId = columnOf(ordering);
  const table = useReactTable({ data: rows, columns, state: { sorting: activeId ? [{ id: activeId, desc: ordering.startsWith("-") }] : [] }, manualSorting: true, getCoreRowModel: getCoreRowModel() });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const from = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(count, page * pageSize);
  const sortedRows = table.getRowModel().rows;
  const pageIds = rows.map((d) => d.id);
  const selection = pageState(selected, pageIds);

  return (
    <div className={cn("flex flex-col gap-3 transition-opacity", fetching && "opacity-70")} aria-busy={fetching}>
      <div className="flex items-center gap-2 @4xl:hidden">
        <label htmlFor="r-sort" className="text-sm text-muted-foreground">{t("table.sortField")}</label>
        <Select value={activeId ?? "created"} onValueChange={(id) => onOrdering(ORDER[id].first === "-" ? `-${ORDER[id].field}` : ORDER[id].field)}>
          <SelectTrigger id="r-sort" size="sm" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.keys(ORDER).map((id) => (
              <SelectItem key={id} value={id}>{t(`columns.${id === "title" ? "deal" : id}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="outline" size="icon" className="size-8" aria-label={t("table.reverse")} onClick={() => onOrdering(ordering.startsWith("-") ? ordering.slice(1) : `-${ordering}`)}>
          {ordering.startsWith("-") ? <ArrowDown /> : <ArrowUp />}
        </Button>
      </div>
      <ul className="flex flex-col gap-2 @4xl:hidden" aria-label={t("table.label")}>
        {sortedRows.map(({ original: d }) => (
          <li key={d.id} className={cn("flex gap-3 rounded-lg border bg-card p-3 text-sm", selected.has(d.id) && "border-primary/60 bg-primary/5")}>
            <Checkbox className="mt-0.5 shrink-0" checked={selected.has(d.id)} onCheckedChange={() => onToggle(d.id)} aria-label={t("select.row", { title: d.title })} />
            <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <Link to={dealPath(d)} className="-my-3 line-clamp-2 min-w-0 py-3 break-words font-medium text-primary underline-offset-4 hover:underline">{d.title}</Link>
              <StatusBadge status={d.status} />
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{[d.contact_name, stageLabel(d), d.source].filter(Boolean).join(" · ")}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <Tags names={d.tags} colors={tagColors} />
              <span className="font-medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                {formatMoney(d.value)}
                {Number(d.recurring_value) > 0 && <span className="ml-1 text-xs font-normal text-muted-foreground">+ {formatMoney(d.recurring_value)}{t("totals.perMonth")}</span>}
              </span>
            </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border @4xl:block">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">{t("table.label")}</caption>
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                <th scope="col" className="w-10 px-3 py-2">
                  <Checkbox checked={selection === "all" ? true : selection === "some" ? "indeterminate" : false} onCheckedChange={(on) => onTogglePage(on === true)} aria-label={t("select.page")} />
                </th>
                {hg.headers.map((h) => {
                  const dir = h.column.getIsSorted();
                  const right = h.column.columnDef.meta?.align === "right";
                  return (
                    <th key={h.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : h.column.getCanSort() ? "none" : undefined} className={cn("px-3 py-2 font-medium whitespace-nowrap", right && "text-right", h.column.columnDef.meta?.w, h.column.columnDef.meta?.hide)}>
                      {h.column.getCanSort() ? (
                        <button type="button" onClick={() => onOrdering(nextOrdering(h.column.id, ordering))} className={cn("inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", right && "flex-row-reverse")} aria-label={t("table.sortBy", { column: h.column.columnDef.header })}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === "asc" ? <ArrowUp className="size-3" aria-hidden="true" /> : dir === "desc" ? <ArrowDown className="size-3" aria-hidden="true" /> : <ArrowUpDown className="size-3 opacity-50" aria-hidden="true" />}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y">
            {sortedRows.map((row) => (
              <tr key={row.id} className={cn("hover:bg-muted/30", selected.has(row.original.id) && "bg-primary/5")}>
                <td className="w-10 px-3 py-2 align-middle">
                  <Checkbox checked={selected.has(row.original.id)} onCheckedChange={() => onToggle(row.original.id)} aria-label={t("select.row", { title: row.original.title })} />
                </td>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={cn("px-3 py-2 align-middle", cell.column.columnDef.meta?.align === "right" && "text-right tabular-nums whitespace-nowrap", cell.column.columnDef.meta?.hide)}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground" aria-live="polite">{t("pagination.range", { from: formatNumber(from), to: formatNumber(to), total: formatNumber(count) })}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-muted-foreground">
            {t("pagination.perPage")}
            <Select value={String(pageSize)} onValueChange={(v) => onPageSize(Number(v))}>
              <SelectTrigger size="sm" className="w-[4.5rem]" aria-label={t("pagination.perPage")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((n) => (
                  <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <Button variant="outline" size="icon" className="size-8" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("pagination.prev")}>
            <ChevronLeft />
          </Button>
          <span className="min-w-20 text-center text-muted-foreground" style={{ fontVariantNumeric: "tabular-nums" }}>{t("pagination.page", { page: formatNumber(page), pages: formatNumber(pages) })}</span>
          <Button variant="outline" size="icon" className="size-8" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("pagination.next")}>
            <ChevronRight />
          </Button>
        </div>
      </div>
    </div>
  );
}
