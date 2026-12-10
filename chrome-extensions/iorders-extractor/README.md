# iOrders.ca Restaurant Extractor (Chrome Extension)

A Manifest V3 Chrome extension that detects restaurants powered by **iOrders.ca**
as you browse, and collects their details (name, address, phone, ordering URL)
for outreach / lead generation.

## How it works

iOrders-powered restaurant sites (e.g. `milu.ca`) embed their online ordering
links on the `orders.iorders.online` subdomain, usually inside location cards:

```html
<div class="single-card" data-url="https://orders.iorders.online/<slug>/">
  <h3>Restaurant Name</h3>
  <p class="address"><a href="...">123 Main St, City</a></p>
  <p class="phone"><a href="tel:+1...">+1 555-555-5555</a></p>
</div>
```

The content script scans every page for that footprint (`orders.iorders.online`
/ `*.iorders.ca` links and the `[data-url]` card structure), extracts the lead,
and sends it to the background service worker, which stores it in
`chrome.storage.local` — deduped by ordering URL.

## Install (Load unpacked)

1. Open `chrome://extensions` in Chrome / Edge.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked**.
4. Select this `iorders-extractor` folder.
5. Pin the extension to your toolbar.

## Use

- Browse restaurant websites (Google Maps listings, directories, direct visits).
  When you land on an iOrders-powered site, the badge shows the number of
  locations detected and the lead is saved automatically.
- Click the extension icon to view collected restaurants.
- **Scan this page** — re-runs detection on the current tab (useful for SPAs
  that load content after idle).
- **Export CSV** — downloads `iorders-restaurants-YYYY-MM-DD.csv` with columns:
  `name, address, phone, ordering_url, maps_url, source_url, first_seen, last_seen`.
- **Clear all** — empties the stored list.

## Detection signals

- Any `href`, `data-url`, `data-href`, `src`, or `action` attribute pointing to
  a host matching `*.iorders.online` or `*.iorders.ca`.
- The `.single-card[data-url]` location-card structure (extracts name/address/
  phone/maps link per location).
- Page-level fallback: restaurant name from `og:site_name` / `<title>`, phone
  from the first `tel:` link.

## Files

- `manifest.json` — MV3 manifest.
- `content.js` — page scanner / extractor.
- `background.js` — storage + badge.
- `popup.html` / `popup.js` / `popup.css` — UI.
- `icons/` — add your own `icon16/48/128.png` (the manifest references them;
  Chrome shows a default if missing).

## Notes

- The extension only reads publicly visible page content. It does not submit
  forms or place orders.
- A site is only detected if it actually links to the iOrders ordering platform.
  Pure marketing pages on `iorders.ca` itself are not restaurants and are
  ignored.