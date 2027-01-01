"use client";

import { useEffect } from "react";
import { uiSound } from "@/lib/uiSound";

/** One listener gives every menu button a sound. Driving pads stay silent. */
export default function UiSounds() {
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const button = (event.target as Element).closest?.("button");
      if (button && !button.disabled && !button.closest(".mobile-controls"))
        uiSound(button.classList.contains("primary"));
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);
  return null;
}
