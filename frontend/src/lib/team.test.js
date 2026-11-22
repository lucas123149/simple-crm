import { describe, expect, it } from "vitest";
import { supervisorCandidates, supervisorName, supervisorsOf } from "./team.js";

const users = [
  { id: 1, name: "Ana", supervisor: null },
  { id: 2, name: "Bia", supervisor: 1 },
  { id: 3, name: "Caio", supervisor: 1 },
  { id: 4, name: "Dani", supervisor: 2 },
];

describe("equipe", () => {
  it("aceita o supervisor como objeto {id, name}", () => {
    const objs = [
      { id: 1, name: "Ana", supervisor: null },
      { id: 2, name: "Bia", supervisor: { id: 1, name: "Ana" } },
    ];
    expect(supervisorsOf(objs).map((u) => u.name)).toEqual(["Ana"]);
    expect(supervisorName(objs[1], [])).toBe("Ana");
    expect(supervisorCandidates(objs[0], objs).map((u) => u.name)).toEqual([]);
  });
  it("lista só quem supervisiona alguém", () => {
    expect(supervisorsOf(users).map((u) => u.name)).toEqual(["Ana", "Bia"]);
    expect(supervisorsOf([{ id: 1, supervisor: null }])).toEqual([]);
    expect(supervisorsOf()).toEqual([]);
  });
  it("acha o nome do supervisor", () => {
    expect(supervisorName(users[1], users)).toBe("Ana");
    expect(supervisorName(users[0], users)).toBe("");
  });
  it("candidatos excluem o próprio usuário e quem responde a ele", () => {
    expect(supervisorCandidates(users[1], users).map((u) => u.name)).toEqual(["Ana", "Caio"]);
    expect(supervisorCandidates(users[0], users).map((u) => u.name)).toEqual(["Dani"]);
  });
});