// Único arquivo que importa o Recharts: a tela o carrega sob demanda (React.lazy), então
// a biblioteca fica fora do bundle inicial. Cores vêm dos tokens do tema (claro/escuro).
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const TONES = { primary: "var(--primary)", success: "var(--success)" };

export function Sparkline({ values, tone = "primary" }) {
  const data = values.map((v, i) => ({ i, v }));
  const color = TONES[tone];
  const id = `spark-${tone}`;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.35} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={[0, "dataMax"]} />
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function ChartTooltip({ active, payload, formatValue, formatDate, labels }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" style={{ background: "var(--chart-line)" }} />
        <span className="text-muted-foreground">{formatDate(row.date)}</span>
        <span className="ml-auto font-semibold tabular-nums">{formatValue(row.current)}</span>
      </div>
      {row.previous !== null && (
        <div className="mt-1 flex items-center gap-2">
          <span className="size-2 rounded-full border border-dashed border-muted-foreground" aria-hidden="true" />
          <span className="text-muted-foreground">{formatDate(row.previousDate)}</span>
          <span className="ml-auto font-medium tabular-nums">{formatValue(row.previous)}</span>
        </div>
      )}
      <span className="sr-only">{labels.current} / {labels.previous}</span>
    </div>
  );
}

/** Área do período atual contra o anterior (tracejado). `rows` vem de mergeSeries(). */
export function TrendChart({ rows, tone = "primary", formatValue, formatTick, formatDate, labels, height = 260 }) {
  const color = TONES[tone];
  return (
    <div className="w-full" style={{ height, "--chart-line": color }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tickFormatter={formatTick} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} minTickGap={24} tickMargin={6} />
          <YAxis tickFormatter={formatValue} tickLine={false} axisLine={false} width={52} allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickCount={4} />
          <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltip formatValue={formatValue} formatDate={formatDate} labels={labels} />} />
          <Area type="monotone" dataKey="previous" stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="5 4" fill="none" dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
          <Area type="monotone" dataKey="current" stroke={color} strokeWidth={2} fill="url(#trend-fill)" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}