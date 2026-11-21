// Regras do perfil que não dependem de tela: validação da foto, força da senha e recorte.

export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** @returns {"type"|"size"|null} motivo da recusa (a mensagem é traduzida na tela) */
export function avatarProblem(file, maxMb) {
  if (!AVATAR_TYPES.includes(file.type)) return "type";
  if (file.size > maxMb * 1024 * 1024) return "size";
  return null;
}

const COMMON = ["password", "senha", "qwerty", "123456", "abcdef", "admin", "letmein", "iloveyou", "12345678", "contrasena", "contraseña"];

/**
 * Força de 0 a 4 (0 vazio, 1 muito fraca, 2 fraca, 3 boa, 4 forte). É só um guia visual:
 * quem decide é o servidor (validadores de senha do Django).
 * @param {string} password
 * @param {string[]} [personal]  textos que não devem aparecer na senha (usuário, e-mail)
 */
export function passwordStrength(password, personal = []) {
  if (!password) return { score: 0, longEnough: false };
  const longEnough = password.length >= 8;
  const lower = password.toLowerCase();
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (classes >= 3) points += 1;
  if (classes === 4) points += 1;
  if (new Set(password).size <= Math.ceil(password.length / 3)) points -= 2; // "aaaaaaaa", "abababab"
  if (COMMON.some((word) => lower.includes(word))) points -= 2;
  if (personal.some((text) => text && text.length >= 3 && lower.includes(text.toLowerCase()))) points -= 2;
  if (/^\d+$/.test(password)) points -= 2;
  if (!longEnough) points = Math.min(points, 1);
  return { score: Math.max(1, Math.min(4, points)), longEnough };
}

/** Recorte quadrado centrado com zoom e deslocamento (em fração do lado visível). */
export function cropRect(imgWidth, imgHeight, zoom, offsetX, offsetY) {
  const side = Math.min(imgWidth, imgHeight) / Math.max(1, zoom);
  const maxX = (imgWidth - side) / 2;
  const maxY = (imgHeight - side) / 2;
  const clamp = (v, max) => Math.max(-max, Math.min(max, v));
  const dx = clamp(offsetX * side, maxX);
  const dy = clamp(offsetY * side, maxY);
  return { sx: (imgWidth - side) / 2 + dx, sy: (imgHeight - side) / 2 + dy, side };
}

export const outputTypeFor = (mime) => (mime === "image/png" || mime === "image/webp" ? mime : "image/jpeg");
export const extensionFor = (mime) => ({ "image/png": "png", "image/webp": "webp" })[mime] ?? "jpg";
