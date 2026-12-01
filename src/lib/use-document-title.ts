"use client";

import { useEffect } from "react";

/**
 * Keeps the tab title set to `title`. Next.js re-applies route metadata after client navigations
 * (and may stream it in late), so the title is restored whenever something else changes it.
 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);
}
