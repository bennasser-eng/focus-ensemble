import { NextResponse } from "next/server";
import { pushFeed, MODES, type Mode } from "@/lib/store";
import { cleanText, rateLimited, clientIp } from "@/lib/guard";

export const dynamic = "force-dynamic";

// POST : un encouragement, soit predefini (1 tap), soit libre court.
// Visible 30 minutes sur le mur.
export async function POST(req: Request) {
  if (rateLimited(clientIp(req), 10)) return NextResponse.json({ error: "trop de requetes" }, { status: 429 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const text = cleanText(b?.text, 60);
  const mode = MODES.includes(b?.mode as Mode) ? (b!.mode as Mode) : "concentration";
  if (!text) return NextResponse.json({ error: "encouragement refuse" }, { status: 400 });
  await pushFeed({ type: "encouragement", text, mode, ts: Date.now() });
  return NextResponse.json({ ok: true });
}
