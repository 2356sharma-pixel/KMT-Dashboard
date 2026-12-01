"use client";

import { useEffect } from "react";

/** Drops the one-time intro cookie once Home has shown the intro (see LoginIntro). */
export function ClearIntroCookie() {
  useEffect(() => {
    document.cookie = "kmt_intro=; path=/; max-age=0; samesite=lax";
  }, []);
  return null;
}
