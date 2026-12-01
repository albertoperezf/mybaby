"use client";

import { LoadError, problemOf } from "@/components/load-error";

/** A screen inside the app failed; the navigation stays usable around it. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <LoadError problem={problemOf(error)} retry={retry} error={error} />;
}
