"use client";

import { LoadError, problemOf } from "@/components/load-error";
import { detectLocale } from "@/db/settings";
import { I18nProvider } from "@/i18n";

/** Catches failures above the app screens (such as the local database not opening at all). */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <I18nProvider locale={detectLocale()}>
      <main className="min-h-dvh">
        <LoadError problem={problemOf(error)} retry={retry} error={error} />
      </main>
    </I18nProvider>
  );
}
