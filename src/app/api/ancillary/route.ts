import { safeForHtml } from "@/lib/safeText";
import { currentUser } from "@/lib/auth";
import { loadAncillaryData } from "@/services/ancillaryStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const data = await loadAncillaryData();
  if (!data) {
    return Response.json(
      { error: "No ancillary data has been loaded yet. Run the ancillary import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(safeForHtml(data), { headers: { "Cache-Control": "no-store" } });
}
