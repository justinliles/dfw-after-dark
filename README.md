# Out & About DFW — ChatGPT-curated site

A static, mobile-first DFW events guide: rolling seven-day events, interactive map, category and area filters, saved listings, ticket/organizer and directions links, and anytime destinations.

## No API keys / environment variables

**Source of content:** the existing ChatGPT scheduled task “Events with Nayra.” Each scheduled run researches local event sources using ChatGPT's browsing, then updates `data/events.json` and `data/places.json` in GitHub through the connected GitHub account. Netlify deploys when GitHub pushes to the repository's default branch. There is no Ticketmaster fetch, repository secret, or site-build token.

## One-time publication

1. Create GitHub repository **justinliles/dfw-after-dark** and upload this directory's *contents* to its default branch (not the enclosing `dfw-after-dark/` folder).
2. In Netlify, open the existing project **dfw-after-dark** in Curematics team and link the GitHub repository for continuous deployment. Publish directory is repo root `.`; build command is `node scripts/build-event-pages.cjs` (see `netlify.toml`).
3. Verify first production deploy shows events, map and links. Check next scheduled ChatGPT run writes a new `data/events.json` commit and triggers the Netlify deployment. Until verified, do not claim the website is auto-updating.

## ChatGPT daily publishing contract

- At the beginning of each run, read [the discovery publisher registry](data/discovery-publishers.json). Review CultureMap Dallas and the rendered public Daily DFW Events page for leads, alongside organizer and venue calendars. Do not use private/API routes or copy publisher descriptions or images.
- Review [DFW Area Insider](https://dfwareainsider.com/) as a candidate-only regional calendar. Inspect public dated sections and follow each original event link; ignore the headline count, generic feed URLs and out-of-area records, and verify the exact occurrence, venue and admission directly before deduplicating and publishing. No scraped descriptions or prices carry through without corroboration.
- For Daily DFW, the public HTML can show only a loading shell without rendering. If using a saved rendered response, run `python scripts/discover-daily-dfw.py rendered-events.html` to get deduplicated detail URLs marked for verification. If rendering fails, continue with other sources; do not infer that no events exist.
- Daily DFW lists both ticket-provider and community listings. The listing card may display the previous calendar day relative to its own detail page; some ticketed cards are also marked “Free.” Verify the exact Central date/time, local city/venue, current status and admission with the organizer, venue or authoritative ticket issuer before promotion. Use that authoritative URL in the event feed, cite Daily DFW as a discovery source in the dated edition when used, and avoid duplicate listings for the same title/venue/occurrence. Leave event data unchanged when no new lead qualifies.
- Research events for the next seven America/Chicago calendar days across DFW. Prioritize intimate jazz, concerts, galleries, author events, bookstores, maker markets, games, quirky shops, pet events, creative classes and scenic walks; include other high-quality finds.
- Verify each event's date, time, organizer/source URL, location and ticket/admission details via current organizer/venue pages where possible. Never fabricate details. Omit unverified dates. Preserve valid upcoming listings and existing evergreen destinations.
- Replace `data/events.json` with a JSON array of objects containing `id`, `title`, `category`, `start`, `end`, `venue`, `area`, `address`, `lat`, `lng`, `price`, `url`, `description`, `featured`. Both datetime fields must include Central timezone offsets valid for that date; use `null` for unknown coordinates and omit inaccurate pins. URLs must be real absolute HTTPS event/organizer links, not citation refs. Date-only multi-day programs need carefully verified day hours, not invented continuous operation.
- Keep events deduplicated and sorted chronologically; do not discard upcoming entries without verifying cancellation or expiration. Evergreen destinations go in `data/places.json`, with same display fields according to existing examples.
- Create or update a dated `editions/YYYY-MM-DD.md` written summary with source links and caveats, retaining history. The site itself reads `data/events.json` for live cards and map.
- Commit via the **personal justinliles** GitHub account. Do not write to the Growthware account. Verify the commit exists and inspect Netlify deploy outcome where supported. If publishing fails, notify the user with the exact failed stage; still provide the day's researched radar in ChatGPT.

## Design notes (Out & About DFW brand refresh on v2)

- Fonts (Big Shoulders Display, Hanken Grotesk) and Leaflet are self-hosted in `fonts/` and `vendor/`, so the page no longer depends on Google Fonts or unpkg.
- The data contract is unchanged: the ChatGPT task keeps writing the same `events.json` / `places.json` fields.
- Finished events are hidden automatically; multi-day events show "Through <day>" once they have started.
- Preview any date with `?preview=YYYY-MM-DD` (or `?preview=YYYY-MM-DDTHH:mm`), for example `/?preview=2026-11-12`.
- `index.html` canonical/og URL points at dfwdaily.midnightmeta.dev. Change it if the live domain differs.

## Runtime details

All data loads from local JSON; no backend or account logins. Leaflet uses attributed OpenStreetMap standard tiles in the browser. Do not prefetch, bulk-download or force-refresh tiles. Saved events persist only in local browser storage. The page hides events outside its rolling seven-day window. Map pins use coordinates in the event or place record first, then an exact normalized address lookup in `data/venue-coordinates.json`. The lookup contains approximate street positions from the U.S. Census Geocoder Exact matches, and unknown addresses remain unmapped. External map tiles require internet access for visitors but **no credentials**.

## Brand and domain

The public-facing brand is **Out & About DFW** (tagline: **Less scrolling. More living.**). The canonical domain remains `https://dfwdaily.midnightmeta.dev/`. Keep GitHub repository `justinliles/dfw-after-dark`, the Netlify project `dfw-after-dark`, the existing saved-events localStorage key, and the daily ChatGPT events JSON publishing contract unchanged. This rebrand does not require environment variables.

## Discovery UX (November 15, 2026)

- `index.html` is a concise landing page: up to four curated event highlights, a search box and an "I'm Feeling Lucky" surprise.
- `events.html` contains the complete seven-day directory with day/category/area filters, a map and six cards per page. Pagination affects visible cards, not the filtered map data.
- `search.html` is a separate text-first, Google-style search experience. `discover.js` reads the same GitHub-published `data/events.json` file and returns compact clickable titles, dates, venues and descriptions, 12 per results page.
- "I'm Feeling Lucky" uses only events actually found in the live feed and displays an event choice rather than inventing one. Homepage lucky uses the week's featured/curated listings; search lucky honors matching results when possible.
- The daily ChatGPT research and publishing contract, data files, domain and no-API-key architecture are unchanged.

- County browsing covers the 16 [North Central Texas Council of Governments counties](https://www.nctcog.org/nctedd), plus Cooke and Grayson for nearby listings already in the guide. The static county boundaries were extracted from the [2025 U.S. Census cartographic county file (1:500,000)](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html) using `scripts/import-county-boundaries.py`. Venue-specific county matches use the [U.S. Census Geocoder](https://geocoding.geo.census.gov/geocoder/); no geocoder traffic occurs when a visitor browses. The filter uses an explicit county, a stored exact venue match, known venue coordinates, or a verified single-county city when available. Unmatched events stay visible under All counties. The publishing schema stays compatible; an optional accurate `county` value is accepted.
- City counts come from upcoming events in the rolling seven-day window, not evergreen locations or a census of local activity. Each city links to an Events view with its city filter in the URL. Event pagination and Search both use the bright-orange controls; Home, Events, and Search offer mobile Back to top.

## Visitor-facing release checklist

Every change to discovery, sources, favoriting, search, privacy or another visitor workflow must review `how-it-works.html` for accuracy and add an explicit Technology entry to `data/changelog.json`. Update the guide when behavior changes, and verify both pages on the same published Netlify deploy. Do not count Technology updates as event-feed changes. Exercise the changed workflow in a desktop and a phone-width browser before calling the release complete.

The daily feed's existing `url` remains the verified event-detail fallback. When known, record an exact HTTPS `sourceUrl` and `sourceName`, separate verified `ticketUrl`, and the exact `discoveryUrl` with `discoveryPublisher`. Never substitute a generic publisher homepage for the exact event or infer a ticket vendor from the discovery publisher. Preserve existing fields for carried-forward listings.

## Family Picks in the existing daily radar

- Run `python3 scripts/discover-family.py --day YYYY-MM-DD` for bounded candidate discovery on the four verified public calendars in the publisher registry. It makes no writes. CultureMap Dallas and Daily DFW retain their existing candidate-only paths. Do not publish solely from the scraper: corroborate on the event-specific organizer/venue page, including date/local hours, address, age rule or audience guidance, registration/admission and cancellation or sold-out status. Write original summaries and link the source. A failed source is unavailable, not an empty calendar.
- Preserve optional `familyEvidence` when carrying forward the same occurrence and verified organizer source. Use `audienceMin` and optional `audienceMax` for a documented recommended band; use `minimumRequired` and/or `maximumRequired` only for confirmed admission policy, not ticket prices, chaperone rules, maturity ratings or a recommendation. Record the exact official `sourceUrl`. Omit unknown fields, set `endTBD: true` if end is unverified, and do not invent hours, eligibility, accessibility or availability.
- For an explicitly all-ages event, use `familyEvidence.allAges: true` with the exact HTTPS `ageSource` from the organizer. Keep child ticket and supervision details in `admissionNote` and conditions such as cold or loud effects in `visitorNote`. The all-ages badge is not a substitute for a verified age-fit recommendation. `durationMinutes: [min, max]` can be recorded when that source publishes the range. Age/activity scores do not require a start time; unknown details earn no points.
- `family-picks.js` calculates the badge and score for every current card and re-applies the same rules on each build. Unknown is not zero. Build the site and test the Family Picks age filter, event detail and How It Works. Record the actual count of scored/unscored events on major scoring releases; new events from these sources still go under the daily radar change summary. Maintain separate Technology entries for feature/source changes.

### Sponsored & Featured
The static hub is at `sponsored/index.html`; the featured graphic and footer/navigation entry are independent of the active event feed. For future promotions, add a labeled event or story article to the hub (story cards can link to the existing Detour article). Label paid placements explicitly and do not copy private submission contacts into public files. For a dated homepage feature, update the card link/anchor and both `data-promo-end` timestamps with the UTC offset. The site hides the homepage feature and disables its ticket CTA after the time passes, while retaining the permalink. Do not add promotions to `data/events.json` just to surface them outside the rolling seven-day window.

## DFW Area Insider coverage and map completeness

Use the expanded public calendar (https://dfwareainsider.com/?all=1) and run `node scripts/extract-area-insider.cjs downloaded-full-calendar.html YYYY-MM-DD YYYY-MM-DD` to enumerate dated occurrence leads across the entire rolling window. The extractor is candidate-only: examine all rows for exact organizer/municipal/ticketing evidence, normalize distinct performances by city, venue, title and local start, preserve covered/duplicate/held/excluded reasons, and never treat a missing read as an invalid or zero-event day. Run `node --test scripts/extract-area-insider.test.cjs scripts/event-map.test.cjs`. Prioritize remaining verified first-party opportunities and save a dated audit so coverage does not reset with each edition.

All matching filtered event IDs appear in the Map directory, not just the first page of cards. Venue/address markers, grouped count markers and explicitly approximate Census Texas place reference points represent locations where available. Never treat a city reference point as the venue coordinate. Unlocated events remain accessible in the map directory. Update map coverage tests after any filter or view change.

### January 2 homepage editorial polish
The shortlist excludes events after their one-off start or verified multi-day end at build time and reconciles on page load, every minute and on tab return. Generic editorial art is identified once at the section; unrated Kids Score is omitted on shortlist only, known safety/age restrictions and full detail remain. Top ten cities are sorted by listing count, with a native disclosure for remaining cities. The footer uses the existing event-subscriptions Netlify form with email only and explicit waitlist consent; delivery remains off. Mobile Submit remains in Menu, organizer card and footer. Event detail JSON-LD is retained, explicit free offers are marked without invented stock status and homepage ItemList points to the actual canonical event pages. No new paid service.

### Events browsing and directory
The Events page shows one compact Next Up row, a single scrollable category strip and expandable city/county/family filters. Full tickets, Compact and Map share the same matching feed; saved counters share the browser-local total, including older saved plans. Events by city defaults to the top eight by volume, with A–Z and all-cities controls (homepage remains top ten). The collapsed weekly directory groups exact matching titles at the same venue and preserves every unique occurrence link with a date/time pill. Outdoors is shown under Outdoors & Nature; Pets & Outdoors stays distinct. Unknown Kids Scores are omitted on browsing cards, while genuine age limits and known scores remain. Back to Top appears only on scroll-up outside city and directory sections.
