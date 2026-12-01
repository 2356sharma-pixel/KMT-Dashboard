import { cookies } from "next/headers";
import { KmtEmblem } from "@/components/AppNav";
import { ClearIntroCookie } from "./ClearIntroCookie";

/**
 * Brand intro played once right after sign-in, from the user's reference (DESIGN REF. FOLDER/ref.5.mp4): the emblem rides
 * in from the left with a light sweep across it (no counter, user), the emblem wipes away from the bottom, then the screen splits open from a lit centre line onto the
 * landing. Pure CSS (globals.css, .kmt-intro) so it runs from the first paint, before any script; skipped with reduced motion.
 * The sign-in sets the short-lived `kmt_intro` cookie; this clears it so a reload does not replay the intro.
 */
export async function LoginIntro() {
  if ((await cookies()).get("kmt_intro")?.value !== "1") return null;
  return (
    <div className="kmt-intro" aria-hidden="true">
      <div className="kmt-intro-p l" />
      <div className="kmt-intro-p r" />
      <div className="kmt-intro-logo">
        <KmtEmblem className="w-full" />
      </div>
      <ClearIntroCookie />
    </div>
  );
}
