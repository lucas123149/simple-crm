import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LAST_PIPELINE_KEY = "simple-crm-pipeline"; // o mesmo do kanban

/** Funil escolhido na URL (?funil=); sem ele (ou inválido), o último usado ou o primeiro. */
export function usePickedPipeline(pipelines) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("funil");
  const fallback = localStorage.getItem(LAST_PIPELINE_KEY);
  const pipeline = pipelines?.find((p) => String(p.id) === wanted) ?? pipelines?.find((p) => String(p.id) === fallback) ?? pipelines?.[0] ?? null;
  const setPipeline = (id) => {
    localStorage.setItem(LAST_PIPELINE_KEY, String(id));
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("funil", String(id));
      return next;
    }, { replace: true });
  };
  useEffect(() => {
    if (pipeline && wanted !== String(pipeline.id)) setParams((prev) => { const n = new URLSearchParams(prev); n.set("funil", String(pipeline.id)); return n; }, { replace: true });
  }, [pipeline, wanted, setParams]);
  return { pipeline, setPipeline };
}

export function PipelinePicker({ pipelines, value, onChange }) {
  const { t } = useTranslation("config");
  return (
    <Select value={value ? String(value) : undefined} onValueChange={onChange}>
      <SelectTrigger className="w-52" aria-label={t("pipeline.pick")}>
        <SelectValue placeholder={t("pipeline.pick")} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {pipelines.map((p) => (
            <SelectItem key={p.id} value={String(p.id)}>
              {p.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
