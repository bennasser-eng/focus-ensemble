// Garde-fous minimaux pour un mur public anonyme.
// Ce n'est PAS une moderation complete : avant un lancement public
// large, ajoute un bouton "signaler", une liste de mots interdits
// tenue a jour et, si abus, un captcha (Cloudflare Turnstile).

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|fr|net|org|io|xyz|top)\b)/i;
const CONTACT_RE = /(@|\+?\d[\d\s.-]{7,}\d)/; // email ou telephone

export function cleanText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length < 2 || text.length > maxLen) return null;
  if (URL_RE.test(text) || CONTACT_RE.test(text)) return null; // pas de pub, pas de contact
  return text;
}

// Rate-limit memoire par IP : approximatif en serverless (chaque
// instance compte separement) mais bloque deja les scripts simples.
// Pour un vrai rate-limit partage : Upstash Ratelimit sur le meme Redis.
const hits = new Map<string, number[]>();

export function rateLimited(ip: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 10_000) hits.clear(); // borne memoire grossiere
  return arr.length > maxPerMinute;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
