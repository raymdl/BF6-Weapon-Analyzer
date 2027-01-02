# Build links

A Cloudflare Worker that gives shared builds their own preview text in Discord,
Reddit and similar apps, then opens the build on the site. It takes the site's
[share link](../../docs/USER_GUIDE.md#share-link-format) with `?` in place of `#`:

```text
https://bf6-builds.kdm-analytics.workers.dev/?w=nsw4&a=S9M15B7G49L3A15
```

Copy Link on the site also asks for a picture of the build, for one weapon or two.
Browser Run photographs the site's card page (`index.html?card=1#<build>`,
[build-card.js](../../ui/build-card.js)) and the R2 bucket `bf6-build-pictures` keeps
it until the version or date in the site's header changes. Links written by hand or
by a bot never draw one: they show the picture if it exists, otherwise the general
one. The free plan draws one picture every 10 seconds and 10 minutes' worth a day, and one address can ask for about 5 new pictures a minute.

It reads `data/build-links.json` from the live site and keeps it for 10 minutes, so a
data update needs no deploy. The site's publish job writes that file with
[link-data.mjs](link-data.mjs): only the names and what fits which weapon, because
reading the full data files takes longer than the 10 ms of processing the free plan
allows a request. A deploy includes a copy, used to warm up and if the site cannot be read. A change to `sim/share-state.js`, `sim/loadout.js` or the files they
import needs a deploy, and any new data field they use must be added to `link-data.mjs`.
Deploy the site before the Worker when the card or that file changes. If the data cannot be read, the preview is generic
and the link still opens the build.

Request logging is on: Cloudflare's dashboard lists each request, with its build, under
Workers & Pages > bf6-builds > Observability for 7 days, and request counts under Metrics.

From this directory, with Wrangler signed in (the first deploy needs the bucket:
`npx wrangler r2 bucket create bf6-build-pictures`):

```powershell
npx wrangler dev
npx wrangler deploy
```
