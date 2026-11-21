import { describe, expect, it } from "vitest";
import { filterDeals, groupByStage, keepInsideWindow, targetStage, toCents } from "./board.js";

const stages = [
  { id: 2, name: "Contato", order: 1 },
  { id: 1, name: "Novo", order: 0 },
  { id: 3, name: "Proposta", order: 2 },
];
const deal = (id, stage, extra = {}) => ({ id, stage, title: `Negócio ${id}`, value: "0", recurring_value: "0", tags: [], updated_at: `2026-11-21T10:0${id}:00Z`, ...extra });

describe("kanban", () => {
  it("agrupa por etapa na ordem das etapas e deixa coluna vazia", () => {
    const groups = groupByStage(stages, [deal(1, 1), deal(2, 1), deal(3, 2)]);
    expect(groups.map((g) => g.stage.name)).toEqual(["Novo", "Contato", "Proposta"]);
    expect(groups.map((g) => g.count)).toEqual([2, 1, 0]);
    expect(groups[0].deals.map((d) => d.id)).toEqual([2, 1]); // mais recente primeiro
  });

  it("soma valores sem erro de ponto flutuante", () => {
    const [novo] = groupByStage(stages, [deal(1, 1, { value: "0.10", recurring_value: "99.90" }), deal(2, 1, { value: "0.20", recurring_value: "0.10" })]);
    expect(novo.value).toBe(0.3);
    expect(novo.recurring).toBe(100);
    expect(toCents("98765432.10")).toBe(9876543210);
  });

  it("filtra por busca (sem acento, em vários campos) e por tag", () => {
    const deals = [deal(1, 1, { title: "Instalação fibra", contact_name: "José", tags: ["quente"] }), deal(2, 1, { title: "Outro", phone: "+5517999990000" })];
    expect(filterDeals(deals, { search: "instalacao" }).map((d) => d.id)).toEqual([1]);
    expect(filterDeals(deals, { search: "jose" }).map((d) => d.id)).toEqual([1]);
    expect(filterDeals(deals, { search: "99990000" }).map((d) => d.id)).toEqual([2]);
    expect(filterDeals(deals, { tag: "quente" }).map((d) => d.id)).toEqual([1]);
    expect(filterDeals(deals, { search: "zzz" })).toEqual([]);
  });

  it("resolve a etapa de destino pelo id da coluna", () => {
    expect(targetStage("stage-2", stages)).toBe(2);
    expect(targetStage("stage-9", stages)).toBeNull();
    expect(targetStage("deal-4", stages)).toBeNull();
    expect(targetStage(null, stages)).toBeNull();
  });
});

describe("keepInsideWindow", () => {
  const rect = { left: 40, right: 360 };
  const win = { width: 390 };
  it("segura o cartão dentro da tela nos dois lados", () => {
    expect(keepInsideWindow({ transform: { x: 200, y: 5, scaleX: 1, scaleY: 1 }, draggingNodeRect: rect, windowRect: win }).x).toBe(30);
    expect(keepInsideWindow({ transform: { x: -500, y: 0, scaleX: 1, scaleY: 1 }, draggingNodeRect: rect, windowRect: win }).x).toBe(-40);
    expect(keepInsideWindow({ transform: { x: 10, y: 0, scaleX: 1, scaleY: 1 }, draggingNodeRect: rect, windowRect: win }).x).toBe(10);
  });
  it("sem medidas devolve o transform", () => {
    const t = { x: 9, y: 9, scaleX: 1, scaleY: 1 };
    expect(keepInsideWindow({ transform: t, draggingNodeRect: null, windowRect: null })).toBe(t);
  });
});