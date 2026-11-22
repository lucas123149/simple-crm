import { describe, expect, it } from "vitest";
import { canDeleteNote, noteText, optimisticNote, sortNotes } from "./notes.js";

const me = { id: 1, name: "Lucas", avatar: null, roles: { supervisor: false } };

describe("anotações", () => {
  it("só autor ou supervisor apaga", () => {
    expect(canDeleteNote({ author: { id: 1 } }, me)).toBe(true);
    expect(canDeleteNote({ author: { id: 2 } }, me)).toBe(false);
    expect(canDeleteNote({ author: { id: 2 } }, { ...me, roles: { supervisor: true } })).toBe(true);
    expect(canDeleteNote({ author: null }, me)).toBe(false);
    expect(canDeleteNote({ author: { id: 1 } }, null)).toBe(false);
  });
  it("ordena do mais novo ao mais antigo, com as pendentes no topo", () => {
    const sorted = sortNotes([
      { id: 1, created_at: "2026-11-01T10:00:00Z" },
      { id: 3, created_at: "2026-11-03T10:00:00Z" },
      { id: "tmp-1", created_at: "2026-11-02T10:00:00Z", pending: true },
      { id: 2, created_at: "2026-11-02T10:00:00Z" },
    ]);
    expect(sorted.map((n) => n.id)).toEqual(["tmp-1", 3, 2, 1]);
  });
  it("monta a nota otimista com o autor logado", () => {
    const n = optimisticNote("Ligar amanhã", me, new Date("2026-11-21T12:00:00Z"));
    expect(n).toMatchObject({ text: "Ligar amanhã", pending: true, author: { id: 1, name: "Lucas" } });
    expect(n.id.startsWith("tmp-")).toBe(true);
  });
  it("não envia texto em branco", () => {
    expect(noteText("   \n ")).toBe("");
    expect(noteText("  oi ")).toBe("oi");
  });
});