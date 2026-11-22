import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const LANGS = ["pt-BR", "en", "es"];
const NAMESPACES = ["common", "auth", "funil", "perfil", "config", "relatorios", "dashboard", "ia", "tour"];
const load = (lang, ns) => JSON.parse(fs.readFileSync(path.join(root, "locales", lang, `${ns}.json`), "utf8"));

function flatten(obj, prefix = "") {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flatten(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
const placeholders = (text) => (String(text).match(/{{\s*\w+\s*}}/g) ?? []).sort().join(",");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

describe("traduções", () => {
  for (const ns of NAMESPACES) {
    it(`${ns}: pt-BR, en e es têm as mesmas chaves e variáveis`, () => {
      const base = load("pt-BR", ns);
      const baseKeys = flatten(base).sort();
      for (const lang of LANGS.slice(1)) {
        const other = load(lang, ns);
        expect(flatten(other).sort(), `${lang}/${ns}`).toEqual(baseKeys);
      }
      const get = (obj, key) => key.split(".").reduce((o, k) => o?.[k], obj);
      for (const key of baseKeys) for (const lang of LANGS.slice(1)) expect(placeholders(get(load(lang, ns), key)), `${lang}/${ns}:${key}`).toBe(placeholders(get(base, key)));
    });
  }

  it.each([
    ["funil", [path.join("components", "funil"), path.join("pages", "funil.jsx")]],
    ["perfil", [path.join("components", "perfil"), path.join("pages", "perfil.jsx")]],
    ["config", [path.join("components", "config"), path.join("pages", "config")]],
    ["relatorios", [path.join("components", "relatorios"), path.join("pages", "relatorios.jsx")]],
    ["dashboard", [path.join("components", "dashboard"), path.join("pages", "dashboard.jsx")]],
    ["ia", [path.join("pages", "ia.jsx")]],
  ])("toda chave usada nas telas de %s existe em pt-BR", (ns, dirs) => {
    const keys = new Set(flatten(load("pt-BR", ns)));
    const files = dirs.flatMap((d) => (fs.existsSync(path.join(root, d)) && fs.statSync(path.join(root, d)).isDirectory() ? walk(path.join(root, d)) : [path.join(root, d)])).filter((f) => f.endsWith(".jsx") && fs.existsSync(f));
    const missing = [];
    for (const file of files) {
      for (const [, key] of fs.readFileSync(file, "utf8").matchAll(/\bt\(\s*["']([A-Za-z0-9_.]+)["']/g)) {
        const line = fs.readFileSync(file, "utf8").split("\n").find((l) => l.includes(key));
        if (/ns:\s*"common"/.test(line ?? "")) continue; // chave de outro namespace, pedida explicitamente
        if (!keys.has(key) && !keys.has(`${key}_other`)) missing.push(`${path.basename(file)}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
