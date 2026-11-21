import type { Metadata } from "next";

export const metadata: Metadata = { title: "PO Dashboard | KM Trans Fleet Dashboard" };

// The user's PO dashboard template in the shared look (ADR-022); it loads its data from /api/po.
export default function PoPage() {
  return <iframe src="/legacy/po.html" title="PO Dashboard" className="block h-full w-full border-0" />;
}
