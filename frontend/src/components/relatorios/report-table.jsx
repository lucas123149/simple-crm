import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TagChip } from "@/components/funil/deal-card";
import { StatusBadge } from "@/components/relatorios/status-badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format.js";
import { PAGE_SIZES } from "@/lib/reports.js";
import { cn } from "@/lib/utils";

const shortDate = (iso) => (iso ? new Intl.DateTimeFormat(undefined, { dateStyle: "short" }).format(new Date(iso)) : "—");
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
 * Tabela com TanStack Table. A paginação é do servidor; a ordenação vale para a página exibida
 * (a API ainda não tem `ordering`). Em telas estreitas, vira lista de cartões.
 */
export function ReportTable({ rows, count, page, pageSize, onPage, onPageSize, pipelines, tagColors, fetching }) {
  const { t } = useTranslation("relatorios");
  const [sorting, setSorting] = useState([]);
  const stageLabel = useMemo(() => {
    const map = new Map();
    for (const p of pipelines) for (const s of p.stages) map.set(s.id, `${p.name} / ${s.name}`);
    return (d) => map.get(d.stage) ?? "—";
  }, [pipelines]);

  const columns = useMemo(
    () => [
      { id: "title", header: t("columns.deal"), accessorFn: (d) => d.title.toLowerCase(), cell: ({ row: { original: d } }) => (
        <div className="min-w-0 max-w-xs">
          <Link to={dealPath(d)} className="block truncate font-medium text-primary underline-offset-4 hover:underline" title={d.title}>{d.title}</Link>
          {d.contact_name && <span className="block truncate text-xs text-muted-foreground" title={d.contact_name}>{d.contact_name}</span>}
        </div>
      ) },
      { id: "stage", header: t("columns.stage"), accessorFn: (d) => stageLabel(d), cell: ({ getValue }) => <span className="block max-w-44 truncate" title={getValue()}>{getValue()}</span> },
      { id: "status", header: t("columns.status"), accessorKey: "status", cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
      { id: "source", header: t("columns.source"), accessorFn: (d) => d.source || "", cell: ({ getValue }) => <span className="block max-w-32 truncate" title={getValue()}>{getValue() || "—"}</span> },
      { id: "tags", header: t("columns.tags"), accessorFn: (d) => d.tags, enableSorting: false, cell: ({ getValue }) => <Tags names={getValue()} colors={tagColors} /> },
      { id: "value", header: t("columns.value"), accessorFn: (d) => Number(d.value), meta: { align: "right" }, cell: ({ getValue }) => formatMoney(getValue()) },
      { id: "recurring", header: t("columns.recurring"), accessorFn: (d) => Number(d.recurring_value), meta: { align: "right" }, cell: ({ getValue }) => formatMoney(getValue()) },
      { id: "created", header: t("columns.created"), accessorFn: (d) => d.created_at, cell: ({ getValue }) => <span className="whitespace-nowrap" title={formatDateTime(getValue())}>{shortDate(getValue())}</span> },
      { id: "closed", header: t("columns.closed"), accessorFn: (d) => d.closed_at ?? "", cell: ({ getValue }) => <span className="whitespace-nowrap">{shortDate(getValue() || null)}</span> },
    ],
    [t, stageLabel, tagColors],
  );

  const table = useReactTable({ data: rows, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), enableSortingRemoval: true });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const from = count === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(count, page * pageSize);
  const sortedRows = table.getRowModel().rows;

  return (
    <div className={cn("flex flex-col gap-3 transition-opacity", fetching && "opacity-70")} aria-busy={fetching}>
      <ul className="flex flex-col gap-2 md:hidden" aria-label={t("table.label")}>
        {sortedRows.map(({ original: d }) => (
          <li key={d.id} className="rounded-lg border bg-card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <Link to={dealPath(d)} className="line-clamp-2 min-w-0 break-words font-medium text-primary underline-offset-4 hover:underline">{d.title}</Link>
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
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{t("table.label")}</caption>
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const dir = h.column.getIsSorted();
                  const right = h.column.columnDef.meta?.align === "right";
                  return (
                    <th key={h.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : h.column.getCanSort() ? "none" : undefined} className={cn("px-3 py-2 font-medium whitespace-nowrap", right && "text-right")}>
                      {h.column.getCanSort() ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn("inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", right && "flex-row-reverse")} aria-label={t("table.sortBy", { column: h.column.columnDef.header })}>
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
              <tr key={row.id} className="hover:bg-muted/30">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className={cn("px-3 py-2 align-middle", cell.column.columnDef.meta?.align === "right" && "text-right tabular-nums whitespace-nowrap")}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sorting.length > 0 && <p className="text-xs text-muted-foreground">{t("table.sortNote")}</p>}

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
