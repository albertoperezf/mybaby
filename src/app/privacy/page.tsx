import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-5 px-5 pb-12 pt-[calc(env(safe-area-inset-top)+2rem)] leading-relaxed">
      <Link href="/" className="inline-flex min-h-11 w-fit items-center font-semibold text-primary underline">
        Back
      </Link>
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p>
        Everything you enter (babies, feedings, diapers, sleep, reminders, growth measurements, vaccines, medications,
        doctor visit notes) is stored in your browser&apos;s IndexedDB on this device. By default it is never sent to a
        server. There are no accounts and no ads.
      </p>
      <h2 className="text-xl font-semibold">Backups</h2>
      <p>
        Because data lives only on your device, clearing browser data or losing the device deletes it. Use Settings →
        Backup to export a plain or AES-256 encrypted JSON backup (or CSV files) and keep it somewhere safe. Passphrases
        are never saved. Importing a file merges it back in.
      </p>
      <h2 className="text-xl font-semibold">Sharing with a partner (optional)</h2>
      <p>
        If you choose Settings → Share with your partner (only available when the site owner has set it up), the
        selected baby&apos;s entries are encrypted on your device and kept on the site&apos;s server so the other
        parent&apos;s phone can fetch them. The encryption key lives only in the invite link&apos;s fragment, which
        browsers never send to a server, so the server stores data it cannot read: the sizes and times of updates are
        visible, but names, notes and health data are not. Anyone who has the invite link can read and edit that baby,
        so send it only to your partner. Stopping sharing deletes the encrypted copy from the server; each phone keeps
        its own data. Unused shared copies are deleted automatically after 180 days.
      </p>
      <h2 className="text-xl font-semibold">Network</h2>
      <p>
        The site serves the app files and the anonymous statistics described below; the app&apos;s content security
        policy blocks it from contacting any other server. Optional closed-app alerts (off by default, only if the site
        owner has set them up) send an anonymous push address and the times of your reminders to the site&apos;s server
        and a scheduling service so a notification can be delivered later. Baby names, notes and health data are never
        sent; the notification text is built on your device.
      </p>
      <h2 className="text-xl font-semibold">Feedback (optional)</h2>
      <p>
        If you use Settings &rarr; Send feedback, your message, the email you choose to add (only to reply to you) and,
        unless you untick it, basic technical details (app version, browser and system, screen size, language, theme and
        the screen you were on) are sent to the site&apos;s server and filed as a private issue for the site owner. Your
        baby&apos;s data and entries are never included. Nothing is sent unless you press Send.
      </p>
      <h2 className="text-xl font-semibold">Site statistics</h2>
      <p>
        The site owner uses Vercel Web Analytics and Speed Insights to count visits and measure loading speed. They
        record page paths (with query parameters stripped, for example /app/vaccines), coarse anonymous feature counts
        (such as &ldquo;sleep timer used&rdquo; or &ldquo;backup exported&rdquo;), country, browser, device type and
        performance timings. They use no cookies, do not follow you across sites and never see anything you enter in the
        app. The requests go to this site&apos;s own address, not to a third-party origin.
      </p>
      <h2 className="text-xl font-semibold">Medical disclaimer</h2>
      <p>
        This app is a personal log, not a medical device. Growth percentiles use the WHO Child Growth Standards for
        information only and do not diagnose anything. Contact your pediatrician with any concern, and call emergency
        services in an emergency.
      </p>
    </main>
  );
}
