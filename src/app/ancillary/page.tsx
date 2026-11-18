import type { Metadata } from "next";
import { AncillaryDashboard } from "@/features/ancillary/AncillaryDashboard";

export const metadata: Metadata = { title: "Ancillary Vendors | KM Trans Fleet Dashboard" };

export default function AncillaryPage() {
  return <AncillaryDashboard />;
}
