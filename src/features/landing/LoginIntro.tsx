import { KmtEmblem } from "@/components/AppNav";

/**
 * Brand intro played once right after sign-in, from the user's reference (DESIGN REF. FOLDER/ref.5.mp4): the emblem rides
 * in from the left with a light sweep across it, wipes away from the bottom, then the screen splits open from a lit centre
 * line onto the landing. Pure CSS (globals.css, .kmt-intro).
 * It sits hidden in Home's static shell, and the inline script below shows it before the first paint when the sign-in
 * left the short-lived `kmt_intro` cookie (then drops the cookie, so a reload does not replay it). Reading the cookie on
 * the server instead made the overlay stream in late, so Home flashed once before the intro.
 */
const SHOW = `(function(){var e=document.getElementById("kmt-intro");if(e&&document.cookie.indexOf("kmt_intro=1")>-1){e.hidden=false;document.cookie="kmt_intro=; path=/; max-age=0; samesite=lax"}})()`;

export function LoginIntro() {
  return (
    <>
      <div id="kmt-intro" className="kmt-intro" aria-hidden="true" hidden>
        <div className="kmt-intro-p l" />
        <div className="kmt-intro-p r" />
        <div className="kmt-intro-logo">
          <KmtEmblem className="w-full" />
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SHOW }} />
    </>
  );
}
