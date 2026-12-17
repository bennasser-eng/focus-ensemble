import { NextResponse } from "next/server";
import { pushFeed, readFeed, MODES, type Mode } from "@/lib/store";
import { cleanText, rateLimited, clientIp } from "@/lib/guard";

export const dynamic = "force-dynamic";

// GET : le mur complet (intentions + encouragements) en 1 commande Redis.
export async function GET() {
  const items = await readFeed();
  return NextResponse.json({ items });
}

// POST : publier une intention (visible 2 h, anonyme, sans lien ni contact).
export async function POST(req: Request) {
  if (rateLimited(clientIp(req), 5)) return NextResponse.json({ error: "trop de requetes" }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const text = cleanText(b?.text, 90);
  const mode = MODES.includes(b?.mode as Mode) ? (b!.mode as Mode) : null;
  if (!text || !mode) return NextResponse.json({ error: "intention refusee (vide, trop longue, lien ou contact)" }, { status: 400 });
  await pushFeed({ type: "intention", text, mode, ts: Date.now() });
  return NextResponse.json({ ok: true });
}
