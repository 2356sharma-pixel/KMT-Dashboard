import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ancillary Vendors | KM Trans Fleet Dashboard" };

// The user's Ancillary Vendor Scorecard (ADR-020), restyled to the Supervisor Performance look; it loads its data from /api/ancillary.
export default function AncillaryPage() {
  return <iframe src="/legacy/ancillary.html" title="Ancillary Vendor Scorecard" className="block h-full w-full border-0" />;
}
