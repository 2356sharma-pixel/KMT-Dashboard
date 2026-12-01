import type { NextRequest } from "next/server";
import { currentAdmin, READ_ONLY, READ_ONLY_MSG, sameOrigin } from "@/lib/admin";
import { SOURCES } from "@/features/update/sources";
import { runImport, UserError } from "@/services/updateService";

/** Starts rebuilding a dashboard's data from its folder; the page polls GET /api/update for the result. Admins only. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/update/[id]/run">) {
  if (READ_ONLY) return Response.json({ error: READ_ONLY_MSG }, { status: 403 });
  const admin = await currentAdmin();
  if (!admin || !sameOrigin(req)) return Response.json({ error: "Only an admin can update data." }, { status: 403 });
  const { id } = await ctx.params;
  const s = SOURCES.find((x) => x.id === id);
  if (!s) return Response.json({ error: "Unknown dashboard." }, { status: 404 });
  try {
    return Response.json({ ok: true, job: runImport(s, admin) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
