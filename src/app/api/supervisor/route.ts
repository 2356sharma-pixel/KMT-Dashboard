import { safeForHtml } from "@/lib/safeText";
import { currentAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import { loadSupervisorData } from "@/services/supervisorStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  // admin only (ADR-049): guests and viewers do not see supervisor figures
  if (!(await currentAdmin())) return Response.json({ error: "The Supervisor Performance dashboard is for admins only." }, { status: 403 });
  const data = await loadSupervisorData();
  if (!data) {
    return Response.json(
      { error: "No supervisor data has been loaded yet. Upload the master sheet to see the dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(safeForHtml(data), { headers: { "Cache-Control": "no-store" } });
}
