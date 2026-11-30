# Takes Credit

Offline-first voice billing and khata PWA prototype for neighborhood shops.

## Run locally

```sh
npm install
npm test
npm run start
```

Open the Vite URL in a modern browser. For the phone login prototype, enter any 10-digit number and use OTP `123456`. Email password mode accepts any email and a password with at least four characters. Email magic-link mode displays an inbox confirmation and a local demo completion action. After login, complete the shop setup. On first setup, create and confirm a 4-digit Owner PIN. Its salted PBKDF2 hash is stored locally. Shop settings, role changes, price edits, and product deletion are PIN-gated; local demo recovery verification code is `123456`.

## PWA and local data

The app caches its shell with a service worker and stores the catalog, customer accounts, bills, items, audit records, and sync queue in IndexedDB (localStorage fallback). Browsers require HTTPS or localhost for service-worker and microphone features. Catalog seeds are demo data and can be edited or removed. Authentication and PIN in this prototype are local UI demonstrations, not production security.

## Speech and transcription

Push to Talk uses the browser's on-device Web Speech recognition mode only (`processLocally = true`). It does not send recorded audio to Wispr Flow or a cloud transcription API and never silently falls back to remote recognition. Supported browsers may download a language pack on first use; after that, recognition runs locally. Browser support and available language packs vary. If on-device recognition or the selected language is unavailable, the app explains this and keeps typed notes available. Microphone permission is requested only after the user taps the microphone. Confidence below 0.75 and unmatched products are marked for review.

Catalog OCR can use a host-provided `window.ocrEngine.recognize(file)` adapter; Dhaba thermal printing can use `window.thermalPrinter.print(bill, items)` with browser print as fallback. The sync queue supports `window.takesCreditSync.send({ table, ...record })`; it is separate from voice recognition.

The parser uses deterministic local aliases, common Indian fractions, gram/milliliter/dozen conversions, and price-first math. Unit prices in the catalog are per base unit; for example, a spoken ₹50 of oil at ₹180/liter computes 0.278 liters and retains ₹50 as the line total.

## Supabase adapter

`supabase/schema.sql` defines the five core tables; `supabase/tenancy.sql` adds `shops`, `shop_members`, shop-scoped columns, and restrictive RLS policies. These migrations are applied to the connected Takes Credit project. `sqlite/schema.sql` is the local SQLite mirror. App login remains demo-local by choice, so Supabase REST sync is not enabled for user data yet; RLS denies access until real Supabase Auth sessions and shop-scoped records are integrated. For production, configure SMS and SMTP providers in Supabase, then add tenant-aware auth and server-side authorization. The sync queue also supports a host adapter through `window.takesCreditSync.send({ table, ...record })`. Never expose a service-role key in browser code.

## Docker

Start the production-built app with one command:

```sh
docker compose up --build
```

Then open `http://localhost:3000`. The container serves the PWA on port 3000, with SPA routing for `/privacy-policy` and `/terms-and-conditions`. `.env.example` contains only optional Supabase placeholders; the app builds and starts with no `.env` file and no API keys. Do not put private Gemini credentials or Supabase service-role keys in `VITE_*` variables.

## Deployment

`vercel.json` provides SPA rewrites for custom-domain-ready routes, including `/privacy-policy` and `/terms-and-conditions`. Configure the domain in Vercel separately. Legal pages contain prototype disclosures and should be reviewed by counsel before release.
