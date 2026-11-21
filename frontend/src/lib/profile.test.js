import { describe, expect, it } from "vitest";
import { avatarProblem, cropRect, extensionFor, outputTypeFor, passwordStrength } from "./profile.js";

const file = (type, size) => ({ type, size });

describe("foto de perfil", () => {
  it("aceita jpg, png e webp até o limite", () => {
    expect(avatarProblem(file("image/jpeg", 1000), 2)).toBeNull();
    expect(avatarProblem(file("image/png", 2 * 1024 * 1024), 2)).toBeNull();
    expect(avatarProblem(file("image/webp", 10), 2)).toBeNull();
  });
  it("recusa outros formatos e arquivos grandes", () => {
    expect(avatarProblem(file("image/gif", 10), 2)).toBe("type");
    expect(avatarProblem(file("application/pdf", 10), 2)).toBe("type");
    expect(avatarProblem(file("image/png", 2 * 1024 * 1024 + 1), 2)).toBe("size");
  });
  it("recorta um quadrado centrado e respeita as bordas", () => {
    expect(cropRect(400, 200, 1, 0, 0)).toEqual({ sx: 100, sy: 0, side: 200 });
    expect(cropRect(400, 200, 2, 0, 0)).toEqual({ sx: 150, sy: 50, side: 100 });
    expect(cropRect(400, 200, 1, 9, 9)).toEqual({ sx: 200, sy: 0, side: 200 }); // não passa da borda
    expect(outputTypeFor("image/webp")).toBe("image/webp");
    expect(outputTypeFor("image/jpeg")).toBe("image/jpeg");
    expect(extensionFor("image/jpeg")).toBe("jpg");
  });
});

describe("força da senha", () => {
  it("vazia vale 0 e curta fica muito fraca", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("Ab1!").score).toBe(1);
    expect(passwordStrength("Ab1!").longEnough).toBe(false);
  });
  it("penaliza comum, numérica, repetida e pessoal", () => {
    expect(passwordStrength("12345678").score).toBe(1);
    expect(passwordStrength("password123").score).toBeLessThanOrEqual(2);
    expect(passwordStrength("aaaaaaaaaaaa").score).toBeLessThanOrEqual(2);
    expect(passwordStrength("lucasvieira2026", ["lucasvieira"]).score).toBeLessThanOrEqual(2);
  });
  it("premia tamanho e variedade", () => {
    expect(passwordStrength("Cavalo-Azul-77-Chuva!").score).toBe(4);
    expect(passwordStrength("cavaloazulchuva").score).toBeGreaterThanOrEqual(2);
  });
});
