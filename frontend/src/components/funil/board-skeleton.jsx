import { Skeleton } from "@/components/ui/skeleton";

export function BoardSkeleton() {
  return (
    <div className="-mx-4 flex flex-1 items-start gap-3 overflow-hidden px-4 md:-mx-6 md:px-6" aria-hidden="true">
      {[4, 3, 2, 3].map((cards, c) => (
        <div key={c} className="flex w-72 shrink-0 flex-col gap-2 rounded-xl border bg-muted/60 p-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-3.5 w-20" />
          {Array.from({ length: cards }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  );
}
