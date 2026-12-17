import { NextResponse } from "next/server";
import { heartbeat, leave, MODES, type Mode } from "@/lib/store";
import { rateLimited, clientIp } from "@/lib/guard";

export const dynamic = "force-dynamic";

function parse(body: unknown): { sessionId: string; mode: Mode; action: string } | null {
  const b = body as Record<string, unknown>;
  const sessionId = typeof b.sessionId === "string" ? b.sessionId.slice(0, 64) : "";
  const mode = MODES.includes(b.mode as Mode) ? (b.mode as Mode) : null;
  if (!sessionId || !mode) return null;
  return { sessionId, mode, action: b.action === "leave" ? "leave" : "beat" };
}

export async function POST(req: Request) {
  if (rateLimited(clientIp(req), 10)) return NextResponse.json({ error: "trop de requetes" }, { status: 429 });
  const parsed = parse(await req.json().catch(() => null));
  if (!parsed) return NextResponse.json({ error: "requete invalide" }, { status: 400 });
  if (parsed.action === "leave") {
    await leave(parsed.sessionId, parsed.mode);
    return NextResponse.json({ ok: true });
  }
  const count = await heartbeat(parsed.sessionId, parsed.mode);
  return NextResponse.json({ count });
}
