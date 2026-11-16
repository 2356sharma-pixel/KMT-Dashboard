import type { Metadata } from "next";
import { PartLifeDashboard } from "@/features/part-life/PartLifeDashboard";

export const metadata: Metadata = { title: "Part Life | KM Trans Fleet Dashboard" };

export default function PartLifePage() {
  return <PartLifeDashboard />;
}
