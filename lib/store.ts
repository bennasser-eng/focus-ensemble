// Stockage ephemere de Focus ensemble.
// Production : Upstash Redis via son API REST (aucun SDK a installer).
// Local sans variables d'environnement : memoire du processus,
// suffisant pour tester, faux en serverless multi-instances.
//
// Cles Redis :
//   presence  ZSET  membre = "mode:sessionId", score = dernier heartbeat (ms)
//   feed      LIST  JSON {type, text, mode, ts}, plus recent en tete, tronque a 100
//
// Cout : un heartbeat = 2 commandes (ZADD + ZCARD) + nettoyage
// probabiliste. Un poll du mur = 1 commande (LRANGE).

export type Mode = "concentration" | "etude" | "travail" | "calme";
export const MODES: Mode[] = ["concentration", "etude", "travail", "calme"];

export interface FeedItem {
  type: "intention" | "encouragement";
  text: string;
  mode: Mode;
  ts: number;
}

const PRESENCE_TTL_MS = 75_000; // heartbeat toutes les 30 s cote client
const INTENTION_TTL_MS = 2 * 60 * 60 * 1000;
const ENCOURAGEMENT_TTL_MS = 30 * 60 * 1000;

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
export const usingRedis = Boolean(url && token);

async function redisPipeline(commands: (string | number)[][]): Promise<unknown[]> {
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  const data = (await res.json()) as { result?: unknown; error?: string }[];
  return data.map((d) => {
    if (d.error) throw new Error(d.error);
    return d.result;
  });
}

// --- Repli memoire (dev local uniquement) ---
const memPresence = new Map<string, number>();
const memFeed: FeedItem[] = [];

function memCount(now: number): number {
  for (const [k, ts] of memPresence) if (now - ts > PRESENCE_TTL_MS) memPresence.delete(k);
  return memPresence.size;
}

export async function heartbeat(sessionId: string, mode: Mode): Promise<number> {
  const now = Date.now();
  const member = `${mode}:${sessionId}`;
  if (!usingRedis) {
    memPresence.set(member, now);
    return memCount(now);
  }
  const commands: (string | number)[][] = [["ZADD", "presence", now, member]];
  // Nettoyage des sessions mortes : 1 heartbeat sur 5 en moyenne,
  // pour ne pas payer une commande de plus a chaque battement.
  // Consequence assumee : le compteur peut surestimer quelques
  // secondes apres un depart. C'est un compteur de presence,
  // pas une mesure comptable.
  if (Math.random() < 0.2) commands.push(["ZREMRANGEBYSCORE", "presence", "-inf", now - PRESENCE_TTL_MS]);
  commands.push(["ZCARD", "presence"]);
  const results = await redisPipeline(commands);
  return Number(results[results.length - 1] ?? 0);
}

export async function leave(sessionId: string, mode: Mode): Promise<void> {
  if (!usingRedis) {
    memPresence.delete(`${mode}:${sessionId}`);
    return;
  }
  await redisPipeline([["ZREM", "presence", `${mode}:${sessionId}`]]);
}

export async function pushFeed(item: FeedItem): Promise<void> {
  if (!usingRedis) {
    memFeed.unshift(item);
    memFeed.length = Math.min(memFeed.length, 100);
    return;
  }
  await redisPipeline([
    ["LPUSH", "feed", JSON.stringify(item)],
    ["LTRIM", "feed", 0, 99],
  ]);
}

export async function readFeed(): Promise<FeedItem[]> {
  const now = Date.now();
  let items: FeedItem[];
  if (!usingRedis) {
    items = [...memFeed];
  } else {
    const [raw] = await redisPipeline([["LRANGE", "feed", 0, 59]]);
    items = (raw as string[]).map((s) => {
      try { return JSON.parse(s) as FeedItem; } catch { return null; }
    }).filter((x): x is FeedItem => x !== null);
  }
  return items.filter((i) => now - i.ts < (i.type === "intention" ? INTENTION_TTL_MS : ENCOURAGEMENT_TTL_MS));
}
