import type { NextRequest } from "next/server";
import { currentAdmin, sameOrigin } from "@/lib/admin";
import { CLOUD } from "@/services/cloudUpdate";
import { cloudUpload } from "@/services/cloudUpload";
import { SOURCES } from "@/features/update/sources";
import { addHistory, saveUpload, UserError } from "@/services/updateService";

/** Puts an uploaded .xlsx into the dashboard's folder (form fields: file, replace = file being replaced). Admins only. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/update/[id]/upload">) {
  const admin = await currentAdmin();
  if (!admin || !sameOrigin(req)) return Response.json({ error: "Only an admin can update data." }, { status: 403 });
  const { id } = await ctx.params;
  const s = SOURCES.find((x) => x.id === id);
  if (!s) return Response.json({ error: "Unknown dashboard." }, { status: 404 });
  if (CLOUD) return cloudUpload(req, s, admin);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const replace = form?.get("replace");
  if (!(file instanceof File)) return Response.json({ error: "Choose an Excel file to upload." }, { status: 400 });
  try {
    const saved = await saveUpload(s, file, typeof replace === "string" && replace ? replace : null);
    await addHistory({ at: new Date().toISOString(), by: admin, source: s.id, action: "upload", ok: true, detail: typeof replace === "string" && replace ? `${saved} (replaced ${replace})` : saved });
    return Response.json({ ok: true, saved });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
