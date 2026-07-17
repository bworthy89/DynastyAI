// Inlines Google Fonts (referenced via <link>) into self-contained <style> blocks
// with base64 woff2, so the mockups render with full typography under a strict CSP
// (e.g. published artifacts). The base64 lives only on disk.
import fs from "node:fs";
import path from "node:path";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const files = process.argv.slice(2);
if (!files.length) { console.error("usage: node embed-fonts.mjs <file.html> ..."); process.exit(1); }

async function fetchText(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`GET ${url} -> ${r.status}`);
  return r.text();
}
async function fetchB64(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`GET ${url} -> ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.toString("base64");
}

for (const file of files) {
  let html = fs.readFileSync(file, "utf8");
  const cssUrl = (html.match(/<link[^>]+href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/) || [])[1];
  if (!cssUrl) { console.log(`${path.basename(file)}: no google-fonts link, skipping`); continue; }

  let css = await fetchText(cssUrl);
  const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/g)].map(m => m[1]))];
  let bytes = 0;
  for (const u of urls) {
    const b64 = await fetchB64(u);
    bytes += b64.length;
    css = css.split(u).join(`data:font/woff2;base64,${b64}`);
  }

  // remove preconnect + the stylesheet <link>, inject inlined css
  html = html
    .replace(/\s*<link rel="preconnect"[^>]*>/g, "")
    .replace(/\s*<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2[^"]+"[^>]*>/,
             `\n<style>\n${css}\n</style>`);

  const out = file.replace(/\.html$/, ".embedded.html");
  fs.writeFileSync(out, html);
  console.log(`${path.basename(out)}: inlined ${urls.length} font files (${(bytes/1024/1.37|0)} KB woff2)`);
}
