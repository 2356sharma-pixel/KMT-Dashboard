import { loadSupervisorData } from "@/services/supervisorStore";

export async function GET() {
  const data = await loadSupervisorData();
  if (!data) {
    return Response.json(
      { error: "No supervisor data has been loaded yet. Upload the master sheet to see the dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
