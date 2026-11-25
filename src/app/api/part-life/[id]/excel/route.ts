import { currentAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { partLifeWorkbook } from "@/features/part-life/excel";
import { filtersFromQuery } from "@/features/part-life/filters";
import { filterEvents, fmtDay, summarize } from "@/features/part-life/stats";
import { loadPart, loadPartLifeIndex } from "@/services/partLifeStore";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/part-life/[id]/excel">) {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  // the workbook includes the KM CORRECTIONS sheet: admins only (user, 2026-11-25)
  if (!(await currentAdmin())) return Response.json({ error: "Only an admin can download the Excel workbook." }, { status: 403 });
  const { id } = await ctx.params;
  let filters;
  try {
    filters = filtersFromQuery(req.nextUrl.searchParams);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  const [index, part] = await Promise.all([loadPartLifeIndex(), /^\d+$/.test(id) ? loadPart(Number(id)) : null]);
  if (!index || !part) return Response.json({ error: "That part was not found." }, { status: 404 });

  const events = filterEvents(part.events, index.vehicles, filters);
  const text =
    [
      filters.models?.length && `models ${filters.models.join(", ")}`,
      filters.years?.length && `model years ${filters.years.join(", ")}`,
      filters.vehicles?.length && `vehicles ${filters.vehicles.join(", ")}`,
      filters.from != null && `from ${fmtDay(filters.from)}`,
      filters.to != null && `to ${fmtDay(filters.to)}`,
    ]
      .filter(Boolean)
      .join(", ") || "none";
  const body = await partLifeWorkbook(part.name, summarize(events, index.vehicles), index.vehicles, index.branches, text);
  const file = `Part life - ${part.name.replace(/[^\w .()-]+/g, " ").trim().slice(0, 80)}.xlsx`;
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
