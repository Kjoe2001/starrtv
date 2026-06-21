# SIGNAL — Live Worldwide TV

Streams the public **iptv-org** playlist (`https://iptv-org.github.io/iptv/index.m3u`),
pulled **live** server-side on every load. Built to deploy on **Netlify** (free tier).

---

## What's in here

```
index.html                      The app (player, search, regions, controls)
catalog.json                    Offline fallback snapshot (3,354 channels)
netlify.toml                    Routing + function config
netlify/functions/playlist.js   Fetches the live iptv-org list (beats CORS)
netlify/functions/proxy.js      Plays http:// streams over https:// (beats mixed-content)
```

---

## Deploy (3 steps, ~5 min)

You CANNOT use the drag-and-drop "Netlify Drop" for this version — serverless
functions need a real site. Use either method below.

### Option 1 — Connect a Git repo (recommended)
1. Push this folder to a GitHub repo.
2. In Netlify: **Add new site → Import an existing project → pick the repo.**
3. Leave build command blank, publish directory `.`. Deploy.

### Option 2 — Netlify CLI
```bash
npm install -g netlify-cli
cd this-folder
netlify deploy --prod
```

When it's live, `/api/playlist` and `/api/proxy` activate automatically.

---

## How "force channels to play" works

- **HTTPS streams** play direct (fastest).
- **HTTP streams** are routed through `/api/proxy` so your HTTPS page can play them
  (fixes the mixed-content block that silently kills ~half of channels).
- **Watchdog:** if a stream shows no picture within 7 seconds, it retries once, then
  **auto-skips to the next channel** so the screen never freezes.
- Toggle "auto-skip dead streams" off in the UI if you'd rather it stop and show an error.
- **← / →** keys (or the player buttons) change channel manually. `m` mute, `f` fullscreen.

**Reality check:** these are free community streams. Some are offline or geo-blocked
no matter what — no code can revive a dead source. The proxy + auto-skip maximise what
plays and keep the experience moving past the dead ones.

---

## Why some channels still take a moment

First-frame time depends on the origin server's speed and distance. The build already:
trims the buffer, lowers timeouts so dead streams fail fast, and starts at the live edge.
HTTPS-native channels are sorted first because they tune in quickest. Channels served
from far-away or overloaded free origins will always be slower — that's the source, not
the app.

---

## Google AdSense — READ BEFORE ENABLING

Ad slots are built in but **OFF by default**. Publisher ID `ca-pub-0635411137497187`
is pre-filled.

To turn on: open `index.html`, find `const ENABLE_ADS = false;`, set it to `true`,
and replace `data-ad-slot="0000000000"` with a real ad-unit slot ID from your AdSense
dashboard.

**Serious warning:** AdSense policy prohibits monetising copyrighted video you don't
have rights to, and names streaming/aggregator sites specifically. Running ads on this
IPTV aggregator can trigger a policy strike against your **entire** AdSense account —
not just this site — including suspension and clawback of earnings. Enabling ads here
is your decision and your risk. The safer path is to run these same ad slots on your
own original content instead.
