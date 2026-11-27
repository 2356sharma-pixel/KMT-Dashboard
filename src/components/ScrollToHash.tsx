"use client";

import { useEffect } from "react";

/** Home's figures stream in after the page opens, so the browser's own #anchor jump can miss them; this repeats it once they exist. */
export function ScrollToHash({ id }: { id: string }) {
  useEffect(() => {
    if (location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [id]);
  return null;
}
