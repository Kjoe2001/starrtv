// netlify/functions/playlist.js
// Fetches the iptv-org master playlist SERVER-SIDE (no browser CORS limit),
// parses it into channel JSON, and caches at the edge so it's fast on repeat loads.

const SOURCE = "https://iptv-org.github.io/iptv/index.m3u";

const COUNTRY = {
  us:"United States", uk:"United Kingdom", ca:"Canada", gh:"Ghana", ng:"Nigeria",
  za:"South Africa", ke:"Kenya", in:"India", ae:"UAE", fr:"France", de:"Germany",
  es:"Spain", it:"Italy", br:"Brazil", au:"Australia", jp:"Japan", kr:"South Korea"
};

function ccFromId(tvgId){
  // tvg-id looks like "ABC.us@East" -> country code is after the dot, before @
  const m = /\.([a-z]{2})/i.exec(tvgId || "");
  return m ? m[1].toLowerCase() : "";
}

function parse(text){
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++){
    const line = lines[i];
    if (!line.startsWith("#EXTINF")) continue;
    const name  = (line.split(",").slice(1).join(",") || "Channel").trim();
    const logo  = (line.match(/tvg-logo="([^"]*)"/) || [])[1] || "";
    const group = (line.match(/group-title="([^"]*)"/) || [])[1] || "";
    const tvgId = (line.match(/tvg-id="([^"]*)"/) || [])[1] || "";
    let url = "";
    for (let j = i + 1; j < lines.length; j++){
      const n = lines[j].trim();
      if (n && !n.startsWith("#")) { url = n; break; }
    }
    if (!url) continue;
    const cc = ccFromId(tvgId);
    out.push({
      name, url, logo, group,
      cc: cc || "xx",
      country: COUNTRY[cc] || "Other",
      https: url.startsWith("https://")   // flag so the client can prioritise these
    });
  }
  return out;
}

exports.handler = async () => {
  try {
    const res = await fetch(SOURCE, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error("source " + res.status);
    const text = await res.text();
    const channels = parse(text);

    // de-dupe by url
    const seen = new Set();
    const uniq = [];
    for (const c of channels){ if (!seen.has(c.url)){ seen.add(c.url); uniq.push(c); } }

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        // cache 30 min at edge, serve stale up to a day while revalidating
        "Cache-Control": "public, max-age=300",
        "Netlify-CDN-Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400"
      },
      body: JSON.stringify({ ok: true, count: uniq.length, channels: uniq })
    };
  } catch (err) {
    // Fall back: tell the client to use its embedded catalog
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: JSON.stringify({ ok: false, error: String(err), channels: [] })
    };
  }
};
