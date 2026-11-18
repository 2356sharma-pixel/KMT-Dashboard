import { loadAncillaryData } from "@/services/ancillaryStore";

export async function GET() {
  const data = await loadAncillaryData();
  if (!data) {
    return Response.json(
      { error: "No ancillary data has been loaded yet. Run the ancillary import to see this dashboard." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
