import { DayPicker } from "react-day-picker";
import { enUS, es, ptBR } from "react-day-picker/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LOCALES = { "pt-BR": ptBR, en: enUS, es };
const nav = "inline-flex size-8 coarse:size-11 items-center justify-center rounded-md hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

/** Calendário no estilo shadcn, com os tokens do tema e o locale do i18n. */
export default function Calendar({ lang, labels, className, ...props }) {
  const thisYear = new Date().getFullYear();
  return (
    <DayPicker
      mode="single"
      showOutsideDays
      weekStartsOn={lang === "en" ? 0 : 1}
      locale={LOCALES[lang] ?? ptBR}
      captionLayout="dropdown"
      startMonth={new Date(thisYear - 10, 0)}
      endMonth={new Date(thisYear + 2, 11)}
      labelPrevious={() => labels.prev}
      labelNext={() => labels.next}
      className={cn("p-1", className)}
      classNames={{
        root: "w-fit",
        months: "relative flex flex-col",
        month: "flex flex-col gap-3",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous: nav,
        button_next: nav,
        month_caption: "flex h-8 items-center justify-center coarse:h-11",
        dropdowns: "flex items-center gap-1 text-sm font-medium coarse:text-base",
        dropdown_root: "relative rounded-md border bg-background px-1 has-[select:focus-visible]:ring-[3px] has-[select:focus-visible]:ring-ring/50",
        dropdown: "cursor-pointer bg-background py-0.5 text-sm text-foreground coarse:text-base focus:outline-none",
        caption_label: "hidden",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday: "w-9 coarse:w-11 text-center text-xs font-normal text-muted-foreground",
        week: "mt-1 flex w-full",
        day: "relative size-9 coarse:size-11 p-0 text-center text-sm",
        day_button: cn(buttonVariants({ variant: "ghost" }), "size-9 coarse:size-11 p-0 font-normal tabular-nums aria-selected:opacity-100"),
        selected: "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
        today: "[&>button]:border [&>button]:border-primary",
        outside: "text-muted-foreground",
        disabled: "opacity-50",
        hidden: "invisible",
      }}
      components={{ Chevron: ({ orientation }) => (orientation === "left" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />) }}
      {...props}
    />
  );
}
