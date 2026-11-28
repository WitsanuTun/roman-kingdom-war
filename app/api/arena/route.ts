import { env } from "cloudflare:workers";
import { roomStore } from "@/db/room-store";
import { arenaRequest } from "@/lib/api.mjs";

export const dynamic = "force-dynamic";

function handler(request: Request) {
  if (!env.DB) return Response.json({ error: "ยังไม่ได้เชื่อมฐานข้อมูล" }, { status: 503 });
  return arenaRequest(request, roomStore(env.DB));
}

export { handler as GET, handler as POST };

