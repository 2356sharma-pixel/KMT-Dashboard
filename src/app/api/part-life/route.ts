import { currentAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import { loadPartLifeIndex } from "@/services/partLifeStore";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const index = await loadPartLifeIndex();
  if (!index) {
    return Response.json(
      { error: "No Part Life data has been loaded yet. Run the Part Life import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json({ ...index, admin: !!(await currentAdmin()) }, { headers: { "Cache-Control": "no-store" } });
}
