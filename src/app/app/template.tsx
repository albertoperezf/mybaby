import type { ReactNode } from "react";

// Remounts on each navigation, so every screen eases in.
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-page">{children}</div>;
}
