# MyBabyLog

A private, offline-first PWA for newborn care: feeding and diaper log, reminders, and growth tracking with WHO percentile curves. Built with Next.js (App Router) and deployed on Vercel (`https://mybabylog.vercel.app`).

**Private by default: data stays on the device** (IndexedDB via Dexie). No accounts, no ads. The production CSP (`connect-src 'self'`) stops the app from contacting any other origin. Optionally, two parents can share a baby through an end-to-end-encrypted relay (see [Optional: share a baby with your partner](#optional-share-a-baby-with-your-partner)); without the relay's storage variables the app is fully on-device. The only telemetry is cookieless, anonymous Vercel Web Analytics and Speed Insights (page paths and performance timings, served from the site's own `/_vercel` path), disclosed on the privacy page. Enable both in the Vercel project (Analytics and Speed Insights tabs) after deploying.

## Features (MVP)

- **Feeding log**: one-tap presets (2/3/4 oz or 60/90/120 ml, plus your last amount), floating quick-action button for a 2-tap flow from any screen, back-dated times, notes, milk type, edit and undo. Log for several babies at once (twins).
- **Timers (sleep, breast, pump)**: one-tap live timers on the home screen that survive page reloads — sleep (start/wake up, today's total + nap count), breastfeeding (left/right side switcher and pause), and pumping (side, timer, optional amount; kept separate from baby intake totals). Manual logging and editing for past sleeps, breastfeeds and pump sessions in Quick Log and Log.
- **Diapers**: wet / dirty / both / dry, with optional stool colour, consistency and diaper-rash details; entries can be edited from the Log.
- **Baths**: tub, sponge bath, top & tail or shower, with optional duration, hair washed, products (soap, shampoo, lotion, oil), skin notes (dry, rash, cradle cap, cord area), mood and a note. A Home card logs a bath in one tap and shows this week's baths (it suggests sponge baths for the first two weeks and links to the AAP guidance of about three baths a week); bath can also be one of the Home trackers. Baths appear in the Today strip, the Log (search, filter, edit, delete), the shared day summary, backups, CSV and partner sync.
- **Solid foods and allergens**: log foods with first-time and reaction flags (they don't reset the milk-feed timer or count as milk intake); the **Foods** tab under Health lists foods tried and when each common allergen (peanut, egg, milk, wheat, soy, fish, shellfish, tree nuts, sesame) was first eaten. Informational only.
- **Log search and trends**: search entries, filter by type, jump to a date, and 7/14/30-day trends for milk, diapers and sleep. "Share summary" sends a plain-text recap of today to a partner, nanny or doctor through the share sheet (or copies it).
- **Breast side hint**: the breast timer starts on the side opposite the last session and says so.
- **Shortcuts**: Settings documents the deep links (`/app?quick=feed|diaper|sleep|bath|solid`) for Siri Shortcuts and the home-screen icon menu.
- **Stats**: last fed X ago, daily totals, average interval, 7-day chart.
- **At-a-glance trackers**: the Home hero shows one to three live rings (time since last feed, diaper change, nap or bath), chosen per device in Settings or from the hero's customize button. The layout adapts to the count; diaper interval and awake window are configurable (nap defaults to a typical awake window for the baby's age).
- **Share with your partner**: sync one baby between two phones with an invite link (end-to-end encrypted, no accounts); join from the invite link or by pasting it into an installed app; stop sharing at any time. Needs the optional relay storage below.
- **Reminders**: "next feeding in X hours" with quiet hours, custom reminders (vitamin, medicine, appointment, other; once/daily/weekly), snooze and dismiss, in-app alarms with notifications, `.ics` calendar export.
- **Growth**: weight, length and head circumference per visit, charted against WHO Child Growth Standards (0-5 years) with percentiles; corrected age for preterm babies.
- **Vaccines**: pick a schedule per baby (US CDC 2025 or Spain AEP 2026), see each dose with its recommended window, due-now / upcoming status and "needs 4+ weeks after the previous dose" rules, record a dose in one tap or with date, lot number and clinic, skip a dose, add other vaccines (travel, catch-up), progress summary, optional "visit coming up" reminders, print-friendly vaccine record and CSV export. Schedules live in [src/features/vaccines/schedule-data.ts](src/features/vaccines/schedule-data.ts) with source links and review dates. Informational only: the pediatrician decides what and when, and regional calendars differ.
- **Medications & daily Vitamin D**: log medicines and vitamins with dosage, unit (`ml`, `drops`, `IU`, `mg`, `tsp`, `puffs`), time and notes; one-tap "Give again" cards for recent medicines showing elapsed time since the last dose and today's count; dedicated **Daily Vitamin D** check-in card on Home (with 7-day consistency dots, optional daily 9:00 AM reminder, CDC/AAP guidance note, and per-baby show/hide toggle); quick-fill chips; print-friendly history and CSV export/import; integrated into the daily timeline and Log.
- **Doctor visits**: plan upcoming appointments with a checkable "Questions to ask" list, record doctor's notes, provider, and follow-up dates, optionally schedule a day-before reminder, print visit summaries, and export/import CSV.
- **Developmental milestones**: official CDC *Learn the Signs. Act Early.* checklists (2–24 months across Social/Emotional, Language, Cognitive, and Movement domains), one-tap check-off with dates and notes, age-stage progress bar (corrected-age aware for preterm babies), print, CSV export/import, and inclusion in the Pediatrician PDF report.
- **Baby profile & feeding preferences**: optional blood group (`A+` through `O-`) entered during onboarding or Settings (shown on baby card and Pediatrician PDF report), plus a **Show breastfeeding & pump options** toggle in Settings for bottle-only parents.
- **Pediatrician PDF report**: dedicated print/Save-as-PDF clinical summary (`/app/report`) combining baby details, 7/14/30-day feeding/diaper/sleep averages and daily table, WHO growth percentiles, vaccine status, recent medications, and upcoming visit questions — generated 100% locally with zero storage or upload overhead.
- **Backup & caregiver share**: plain or AES-256-GCM encrypted JSON backup (PBKDF2-SHA256, 310k iterations, passphrase never stored), merge or replace import, share-by-file for a second caregiver (optional single baby, time range, passphrase, omits personal device settings so merging preserves both caregivers' logs and preferences), CSV export/import for feedings, diapers, sleeps, growth, vaccines, medications and visits, weekly backup nudge, `navigator.storage.persist()`.
- **PWA**: installable, offline shell, iOS icons and splash screens, home-screen shortcuts.
- **UI**: mobile-first with bottom nav and thumb-zone button, desktop sidebar dashboard, Light / Dark / Night (red-shifted) themes, English and Spanish, oz/ml and lb-in/kg-cm.
- **Look and feel ("Soft Dawn")**: warm cream and coral by day, plum twilight in dark mode, ember reds at night; one colour per activity (feeding amber, diapers teal, growth green, reminders plum) used consistently; a home hero with a progress ring toward the next feed, time-of-day greeting and baby age; baby avatars and colours; warm bilingual copy; optional automatic Night theme from 9 PM to 6 AM. Colour tokens live in [src/app/globals.css](src/app/globals.css) and every text pair is checked for WCAG AA by the axe e2e tests.

## Getting started

```bash
npm install
npm run dev          # http://localhost:3000  (service worker is disabled in dev)
```

| Script | Purpose |
| --- | --- |
| `npm run build` / `npm start` | Production build and server (needed to test the service worker) |
| `npm test` | Unit and IndexedDB integration tests (Vitest + fake-indexeddb) |
| `npm run e2e` | Playwright tests against a production build: flows, offline, a11y (axe) in 3 themes |
| `npm run typecheck` / `npm run lint` | Type and lint checks |
| `npm run icons` | Regenerate PWA icons and iOS splash screens (`scripts/generate-icons.mjs`) |

Locally, Playwright uses your installed Google Chrome. In CI (`CI=1`) it uses Playwright's Chromium (`npx playwright install --with-deps chromium`).

## Deploy to Vercel

1. Push the repository to GitHub, GitLab or Bitbucket.
2. In Vercel choose **Add New → Project**, import the repo. The framework preset is detected as Next.js; keep the defaults (`npm run build`).
3. No environment variables are needed. (`VERCEL_GIT_COMMIT_SHA` is provided by Vercel and versions the precached pages.)
4. Deploy. Open the production URL on a phone:
   - **Android / Chrome**: use the in-app Install button, or the browser menu.
   - **iPhone / Safari**: Share → Add to Home Screen. This matters: installed PWAs are exempt from Safari's 7-day storage cleanup and are required for notifications.
5. Optional: add a custom domain under Project → Domains. HTTPS is required for the service worker and is automatic on Vercel.

Verify after deploying: open `/manifest.webmanifest`, `/serwist/sw.js`, and run Lighthouse on `/app` (reference build: Performance 97, Accessibility 100, Best Practices 100, SEO 100 on mobile).

## Architecture

```
src/
  app/            routes: / (landing), /privacy, /~offline, /app/* (client app), manifest.ts, sw.ts, serwist/ (SW route)
  components/     app shell, context, UI primitives (Button, Sheet on <dialog>, Toast with undo, ...)
  db/             Dexie schema + versions, types, zod schemas, repo (writes), hooks (live queries), settings
  features/       feeding, reminders, growth, backup, babies, onboarding, nudges
  i18n/           typed en/es messages and provider
  lib/            units, time (tz/DST-safe day buckets), ics, pwa helpers, WHO LMS engine + data
scripts/          icon generator, WHO data builder (python), screenshot helper
tests/            vitest;  e2e/  playwright
```

Key decisions

- **Records are sync-ready from day one**: ULID ids, `updatedAt`, `deletedAt` tombstones and `deviceId` on every row. Import and partner sync merge by id with last-write-wins. `updatedAt` is a hybrid logical clock ([src/lib/clock.ts](src/lib/clock.ts)): still milliseconds, but a local edit is always stamped after any version the device has already received, so a partner phone whose clock runs fast can't make later edits lose.
- **Canonical units**: ml, grams, millimetres and UTC epoch milliseconds are stored. Display units are converted. Each entry also stores its IANA time zone, and "days" are bucketed in that zone with a configurable day-start hour (2 AM feeds count toward the previous evening).
- **Schema changes** go in new `db.version(n)` blocks in [src/db/schema.ts](src/db/schema.ts) and bump `EXPORT_SCHEMA_VERSION` when the export shape changes.
- **WHO data** is the official LMS tables (weight-, length/height- and head-circumference-for-age, 0-5 years), sampled weekly into `src/lib/who/who-lms.json` (~40 KB, lazy-loaded). Rebuild with `python3 scripts/build-who-data.py <dir of xlsx>`. Source: WHO Child Growth Standards.
- **Service worker**: `@serwist/turbopack` builds `src/app/sw.ts` through a route handler. Pages under `/app` are precached so the app opens offline after the first visit.

## Reminders: what they can and can't do

Browsers cannot wake a fully closed web app without a server. By default reminders fire while the app is open or running in the background (a timer, plus a re-check when the app returns to the foreground), show an OS notification if permitted, and set the app badge. For anything critical, use **Add to calendar (.ics)** so the phone's calendar alerts even when the app is closed, or enable the optional Web Push alerts described below.

Optional Web Push alerts (below) add delivery while the app is closed. A delayed-message queue is used instead of Vercel Cron because Cron on the Hobby plan runs at most once a day.

## Optional: share a baby with your partner

Off unless the relay has storage; without it, Settings shows that sharing isn't set up and everything stays on the device.

How it works: one random secret lives only in the invite link's `#fragment` (never sent to a server). Room id, auth token and AES-256-GCM keys are derived from it (HKDF). Each row is encrypted on the phone and pushed to `/api/sync/push`; the relay stores only opaque ciphertext keyed by an HMAC of the row id and keeps the latest version per row. The other phone polls `/api/sync/pull` (every 15 s while visible, and on focus or reconnect) and merges newest-`updatedAt`-wins. Reminders and settings stay per device. Rooms expire after 180 days of inactivity; stopping sharing deletes the room. Code: [src/features/sync](src/features/sync) (client) and [src/server/sync-store.ts](src/server/sync-store.ts) (relay).

Setup: add an Upstash Redis database to the Vercel project (the integration sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`; the app also accepts `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) and redeploy. `/api/sync/config` returns `{"enabled":true}` once configured. Set `SYNC_STORE=memory` only for tests and local development. Note that an app installed to the iPhone Home Screen has its own storage separate from Safari, so partners join from inside the installed app by pasting the invite link.

## Optional: in-app feedback

Settings → Send feedback (and "Report this problem" on error screens) lets parents send a problem, idea or question, with an optional reply email and, unless they untick it, technical details (app version, browser, screen, language, theme, current screen). `/api/feedback` checks the request (same origin, size, 5 per hour per caller, a honeypot field) and files it as a GitHub issue labelled `bug`, `enhancement` or `question`. GitHub then emails you. Baby data is never sent.

Setup: create a fine-grained token limited to the repo with **Issues: Read and write**, then set `FEEDBACK_GITHUB_TOKEN` and `FEEDBACK_REPO` (for example `albertoperezf/mybaby`) in Vercel and redeploy. **The repo must be private**: feedback can contain an email address, so the server refuses to file into a public repo and the form says feedback isn't set up. `FEEDBACK_EMAIL` is an optional fallback that shows a "Send by email" link while the form is off.

## Optional: closed-app alerts (Web Push)

Off unless you configure it; without the environment variables below the app works as before and the Reminders page says push isn't set up.

How it works: when a reminder is created or changes, the app asks `/api/push/schedule` to queue one delayed message per upcoming fire time (next 6 days, re-synced whenever the app opens) in [Upstash QStash](https://upstash.com/docs/qstash). At fire time QStash calls `/api/push/send`, which verifies QStash's signature and sends a Web Push (VAPID) to the device. Nothing is stored in a database. The queue holds the push address, a random reminder id and the time; the push payload is just ids, and the service worker builds the visible text from IndexedDB on the device. Cancel/reschedule uses the returned message ids.

Setup:

1. `npm run push:keys` to generate VAPID keys.
2. Create a free Upstash QStash project and copy the token and the two signing keys.
3. In Vercel → Project → Settings → Environment Variables (Production), set the variables from [.env.example](.env.example): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`. `PUSH_BASE_URL` is only needed for a custom origin (Vercel's production domain is picked up automatically). Redeploy.
4. Open the app on the production URL, Reminders → "Alerts when the app is closed" → turn on, then "Send a test notification".

Notes and limits:

- QStash must reach `/api/push/send`, so use the production domain (preview deployments behind Vercel Authentication and `localhost` won't work).
- Only real browser push hosts (FCM, Mozilla, Apple, Windows) are accepted as subscription endpoints, requests are size/time validated, and `/api/push/send` rejects anything not signed by QStash. There is no per-user auth (the app has no accounts), so the scheduling endpoints are protected by validation and a rate limit (`429` with `Retry-After`). When the Upstash Redis variables from the sharing setup are present, the limit is one counter shared by every server instance ([src/server/rate-limit.ts](src/server/rate-limit.ts), keyed by a hash of the caller's IP); otherwise it falls back to a per-instance count. For extra edge protection, add a Vercel Firewall rate-limit rule on `/api/*` in Vercel → Project → Firewall.
- iOS: requires the app on the Home Screen (16.4+). Android/desktop Chrome, Firefox and Edge work directly.
- Reminders more than 6 days out, or from an app not opened for more than 6 days, won't have queued pushes until the app is opened again.

## Data safety

Browsers can evict IndexedDB. Mitigations built in: persistent-storage request after the first entry, install prompt (with iOS instructions), weekly "back up now" nudge with last-backup date, and one-tap JSON export through the native share sheet on mobile (Save to Files / iCloud). Use Settings → Backup regularly.

## Credits

- UI font: [Nunito](https://fonts.google.com/specimen/Nunito) (SIL Open Font License; license text in `public/fonts/NUNITO-OFL.txt`), self-hosted.
- Growth data: WHO Child Growth Standards.
- Vaccine schedules: CDC Child and Adolescent Immunization Schedule (US) and the Asociación Española de Pediatría calendar (Spain), summarised in the app with links to the originals.

## Medical disclaimer

This is a personal log, not a medical device. Percentiles are informational and not a diagnosis; consult a pediatrician. The vaccine checklist summarises public schedules and is not medical advice; follow your pediatrician and local health authority.

## Roadmap

- **v1**: complete (feeding/diaper log, sleep & breast/pump timers, reminders + optional Web Push, WHO growth curves, vaccine checklist, medication log, doctor-visit notes, pediatrician PDF report, encrypted backup & caregiver share-by-file).
- **v2**: partner sharing is done; next are QR pairing for invites, photo journal, more locales, optional Capacitor wrapper for widgets and native notifications.
