# FoodAllo Customer App (English variant)

Demonstration with fictional data, not in use by any authority.

This is the English version of the citizen app (progressive web app). It lives in `beta/en/customer-app/` and is served at
`https://demo.foodallo.com/en/customer-app/`. The German app in `beta/customer-app/` is unchanged. The two apps share the same
logic, layout and Code 39 barcodes; only the user-facing text, the units, the dates and numbers (en-GB) and the display data are English.

## Start

Serve the folder with any static web server, for example `python3 -m http.server 8000 --bind 127.0.0.1`, and open
`http://127.0.0.1:8000/`. The app loads its data with `fetch`, so it does not work from `file://`.

## Try it out

The sign-in screen has a visitor access for this demonstration:

- **Try as the Meier family (food ration card)**: identity confirmed, digital food ration card plus a drinking water ration card.
- **Try as the Becker family (food ration card)**: the same card layout and barcode.
- **Try as the Mueller family (authentication pending)**: waiting screen, identity still under review.

Food ration cards always apply to the current week, Monday to Sunday.

## Server sync (read only)

`js/abgleich.js` reads collections with `GET <server>/ereignisse?seit=<state>` when the app opens, every 12 seconds and on focus.
The server address comes from the URL path: `/en/customer-app/` reads `/en/v1/ereignisse` (its own data set), `/de/customer-app/` reads `/v1/ereignisse`.
On `https://foodallo.github.io` the full address on `https://demo.foodallo.com` is used. The app never writes to the server.

**Demo reset:** each sync first reads `GET <server>/status` (same base address, `/ereignisse` replaced by `/status`) and remembers the integer `generation` in
`localStorage` under `foodallo.abgleich.generation.en`. When it changes (also while the tab was closed), the app discards the cached server events, its local redemptions
(`foodallo.abgleich.retail.en.v1`, `foodallo.retail.en.ereignisse.v1`) and reads everything again from `seit=0`, so the cards are open again. Keys of the German app are never touched.
If `/status` is missing (404), fails or has no integer `generation`, nothing is discarded and normal polling continues (including the "stand smaller" fallback).

## Service worker

`sw.js` has its own scope (this directory) and its own cache, `foodallo-customer-app-en-3`. `/v1/`, `/en/v1/`, `/de/v1/` and
cross-origin requests are never cached. Local storage and IndexedDB names carry an `en` marker, so the English and German apps do not share state on one origin.

## Data

Copied unchanged from the German app: `data/ereignislog.jsonl`, `data/ereignislog.js` (shared demonstration event log) and `kern/foodallo_kern.js` (shared rule core).
English display copies: issuing points (`data/ausgabestellen.json`), article names, the fictitious population register and the demonstration families.

## Map data

Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Open Database Licence](https://opendatacommons.org/licenses/odbl/).
