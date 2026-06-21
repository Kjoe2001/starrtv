// netlify/functions/proxy.js
// Lightweight HLS proxy. Two jobs:
//   1. Fetch an .m3u8 manifest server-side and rewrite the URLs inside it so every
//      child request (sub-playlists + .ts segments) routes back through this proxy.
//      This makes insecure http:// streams play on an https:// page (no mixed-content
//      block) and satisfies CORS.
//   2. Pass through binary segments (.ts / .aac / .m4s) when asked.
//
// Usage:  /api/proxy?u=<url-encoded stream url>
//
// Note: serverless functions are not ideal for sustained video piping, so we keep
// segment bodies streaming through with short cache headers and let the browser do
// the heavy lifting wherever the origin already speaks https.

function absolutize(line, baseUrl){
  try {
    if (/^https?:\/\//i.test(line)) return line;
    return new URL(line, baseUrl).href;
  } catch { return line; }
}

function proxied(url){
  return "/api/proxy?u=" + encodeURIComponent(url);
}

function rewriteManifest(text, baseUrl){
  return text.split(/\r?\n/).map(line => {
    const t = line.trim();
    if (!t) return line;

    // URI="..." attributes (keys, audio renditions, etc.)
    if (t.startsWith("#")) {
      return line.replace(/URI="([^"]+)"/g, (_, u) =>
        `URI="${proxied(absolutize(u, baseUrl))}"`);
    }
    // a bare URL line (sub-playlist or segment)
    return proxied(absolutize(t, baseUrl));
  }).join("\n");
}

exports.handler = async (event) => {
  const target = event.queryStringParameters && event.queryStringParameters.u;
  if (!target) return { statusCode: 400, body: "missing ?u=" };

  let url;
  try { url = decodeURIComponent(target); } catch { url = target; }

  try {
    const upstream = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "*/*"
      }
    });

    if (!upstream.ok) {
      return { statusCode: 502, headers:{ "Cache-Control":"no-store" },
               body: "upstream " + upstream.status };
    }

    const ctype = (upstream.headers.get("content-type") || "").toLowerCase();
    const isManifest =
      url.includes(".m3u8") ||
      ctype.includes("mpegurl") ||
      ctype.includes("application/vnd.apple");

    if (isManifest) {
      const text = await upstream.text();
      const rewritten = rewriteManifest(text, url);
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/vnd.apple.mpegurl",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store"
        },
        body: rewritten
      };
    }

    // binary segment / key -> pass through base64
    const buf = Buffer.from(await upstream.arrayBuffer());
    return {
      statusCode: 200,
      isBase64Encoded: true,
      headers: {
        "Content-Type": ctype || "video/mp2t",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=15"
      },
      body: buf.toString("base64")
    };
  } catch (err) {
    return { statusCode: 502, headers:{ "Cache-Control":"no-store" },
             body: "proxy error: " + String(err) };
  }
};
