import { currentUser } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { loadPart } from "@/services/partLifeStore";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/part-life/[id]">) {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await ctx.params;
  const part = /^\d+$/.test(id) ? await loadPart(Number(id)) : null;
  if (!part) return Response.json({ error: "That part was not found. Reload the page and pick it again." }, { status: 404 });
  return Response.json(part, { headers: { "Cache-Control": "no-store" } });
}
