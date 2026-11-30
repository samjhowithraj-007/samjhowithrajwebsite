// Builds tech-news-feed.json for the News page (Tech News segment).
// Rule (Raj, 30 Nov 2026): ALL long videos of the Tech Samjho Raj channel (latest 15 from the channel feed, longer than 3 minutes)
// + every video of the "Tech News Decode" playlist (id in tech-news-videos.json "playlist", latest 15), Shorts included. Older longs go in tech-news-videos.json by hand.
// Run by the daily publish workflow; locally: node tools/fetch-tech-news.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";
const CHANNEL = "UCMcwMtuOjp39M0JtLpbwvZg";
const get = async (u, h = {}) => { const r = await fetch(u, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9", cookie: "CONSENT=YES+1; SOCS=CAI", ...h }, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(u + " " + r.status); return r.text(); };
const tag = (x, t) => { const a = x.indexOf("<" + t); if (a < 0) return ""; const b = x.indexOf(">", a) + 1, c = x.indexOf("</" + t + ">", b); return c < 0 ? "" : x.slice(b, c); };
const clean = s => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const entries = xml => xml.split(/<entry>/i).slice(1, 16).map(e => ({ id: clean(tag(e, "yt:videoId")), title: clean(tag(e, "title")), date: clean(tag(e, "published")).slice(0, 10) })).filter(v => v.id);
async function seconds(id) { try { const h = await get("https://www.youtube.com/watch?v=" + id); const m = h.match(/"lengthSeconds":"(\d+)"/); return m ? +m[1] : null; } catch { return null; } }
const out = new Map(); if (process.env.TNDEBUG) console.log("debug on");
try {
  for (const v of entries(await get("https://www.youtube.com/feeds/videos.xml?channel_id=" + CHANNEL))) {
    const s = await seconds(v.id);
    if (s && s > 180) out.set(v.id, { ...v, type: "long" });   // unknown length: skipped, so a Short never slips in through the channel feed
  }
} catch (e) { console.error("channel feed failed:", e.message); }
try {
  const tn = JSON.parse(fs.readFileSync(path.join(ROOT, "tech-news-videos.json"), "utf8")), pl = String(tn.playlist || "").trim();
  if (/^PL[\w-]{10,}$/.test(pl)) for (const v of entries(await get("https://www.youtube.com/feeds/videos.xml?playlist_id=" + pl))) {
    const s = await seconds(v.id);
    out.set(v.id, { ...v, type: s ? (s > 180 ? "long" : "short") : (/#shorts?/i.test(v.title) ? "short" : "") });
  }
} catch (e) { console.error("playlist feed failed:", e.message); }
if (out.size) { fs.writeFileSync(path.join(ROOT, "tech-news-feed.json"), JSON.stringify({ updated: new Date().toISOString(), videos: [...out.values()] }, null, 1) + "\n"); console.log("tech-news-feed.json:", out.size, "videos"); }
else console.log("tech-news-feed.json: nothing fetched, kept the committed file");
