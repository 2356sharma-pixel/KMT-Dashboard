import type { Metadata } from "next";
import { LoginScreen } from "@/features/auth/LoginScreen";

export const metadata: Metadata = { title: "Sign in | KM Trans Fleet Dashboard" };

export default function LoginPage() {
  return <LoginScreen />;
}
