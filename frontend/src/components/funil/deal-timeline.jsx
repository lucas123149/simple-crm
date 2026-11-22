import { ArrowRightLeft, Flag, MessageSquareReply, Send, StickyNote } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatRelative } from "@/lib/format.js";
import { useActivities } from "@/lib/queries.js";
import { cn } from "@/lib/utils";

const KINDS = {
  note: { icon: StickyNote, tone: "bg-warning/15 text-warning" },
  stage_change: { icon: ArrowRightLeft, tone: "bg-info/15 text-info" },
  status_change: { icon: Flag, tone: "bg-success/15 text-success" },
  message_in: { icon: MessageSquareReply, tone: "bg-secondary text-secondary-foreground" },
  message_out: { icon: Send, tone: "bg-secondary text-secondary-foreground" },
};

export function DealTimeline({ dealId }) {
  const { t } = useTranslation("funil");
  const { data: activities, isPending, isError, error, refetch } = useActivities(dealId);

  return (
    <div className="flex flex-col gap-5">
      {isPending && (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      )}
      {isError && (
        <p className="text-sm text-destructive">
          {error.message}{" "}
          <button type="button" className="underline" onClick={() => refetch()}>
            {t("board.retry")}
          </button>
        </p>
      )}
      {activities?.length === 0 && (
        <Empty className="p-4">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <StickyNote />
            </EmptyMedia>
            <EmptyTitle>{t("timeline.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("timeline.empty.description")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {activities?.length > 0 && (
        <ol className="relative flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-border">
          {activities.map((a) => {
            const kind = KINDS[a.kind] ?? KINDS.note;
            return (
              <li key={a.id} className="relative flex gap-3">
                <span className={cn("z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-background", kind.tone)}>
                  <kind.icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{t(`timeline.kinds.${a.kind}`, { defaultValue: a.kind })}</span>
                    {a.author_name && ` · ${a.author_name}`}
                    {" · "}
                    <time dateTime={a.created_at} title={formatDateTime(a.created_at)}>
                      {formatRelative(a.created_at)}
                    </time>
                  </p>
                  {a.text && <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{a.text}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
