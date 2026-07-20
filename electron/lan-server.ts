import { createServer, type IncomingMessage } from "node:http";
import { networkInterfaces } from "node:os";
import { createHash, timingSafeEqual } from "node:crypto";
import type { AnalyzeResult } from "./api-types.js";

// A tiny LAN companion server: the PC (which owns the save file + the parser)
// analyzes the current save and serves the result over the local network so a
// phone or another PC on the same Wi-Fi can view it in a browser. Read-only, and
// gated by a short access code. Binds to 0.0.0.0 so it's reachable on the LAN.

/** Constant-time string compare (SHA-256 digests are fixed-length, so this works
 *  for unequal-length inputs without leaking length via early return). */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Fail-closed access-code check (no configured code → nothing is authorized).
 *  Constant-time so a brute-forcer can't learn how many leading chars matched. */
export function authorize(provided: string | null | undefined, expected: string): boolean {
  if (expected.length === 0 || provided == null) return false;
  return safeEqual(provided, expected);
}

/** A cross-origin request is only allowed to READ our responses when it comes from
 *  a LAN/loopback origin — i.e. the phone UI the PC itself serves. A public website
 *  the user happens to have open (the "0.0.0.0-day" drive-by) has a public Origin,
 *  gets no Allow-Origin header, and is blocked by the browser from reading a reply. */
export function isLanOrigin(origin: string): boolean {
  try {
    const h = new URL(origin).hostname;
    if (h === "localhost" || h.endsWith(".local") || !h.includes(".")) return true;
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
    return /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch {
    return false;
  }
}

interface Iface {
  family: string | number;
  address: string;
  internal: boolean;
}

/** The PC's LAN IPv4, preferring home/private ranges over VPN/virtual adapters. */
export function pickLanIp(ifaces: Record<string, Iface[] | undefined>): string {
  const v4: string[] = [];
  for (const list of Object.values(ifaces)) {
    for (const i of list ?? []) {
      if ((i.family === "IPv4" || i.family === 4) && !i.internal) v4.push(i.address);
    }
  }
  const withPrefix = (p: string) => v4.find((a) => a.startsWith(p));
  return withPrefix("192.168.") ?? withPrefix("10.") ?? withPrefix("172.") ?? v4[0] ?? "127.0.0.1";
}

export interface LanServer {
  code: string;
  ip: string;
  port: number;
  stop: () => void;
}

export interface LanServerOptions {
  apiPort: number;
  code: string;
  analyze: (fresh: boolean) => Promise<AnalyzeResult>; // fresh = re-read the save; rejects if no save is loaded on the PC
}

/** CORS headers for this request — Allow-Origin is only set for a LAN origin. */
function corsHeaders(req: IncomingMessage): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "x-access-code, content-type",
    Vary: "Origin",
  };
  const origin = req.headers.origin;
  if (typeof origin === "string" && isLanOrigin(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function codeFrom(req: IncomingMessage, url: URL): string | null {
  const header = req.headers["x-access-code"];
  if (typeof header === "string" && header.length > 0) return header;
  return url.searchParams.get("code");
}

// Per-IP brute-force throttle: after MAX_FAILS bad codes an IP is blocked for
// BLOCK_MS. In-memory and per-launch, which is all that's needed for a companion
// server that only lives while the desktop app is open.
const MAX_FAILS = 10;
const BLOCK_MS = 60_000;

/** Start the LAN API server. Resolves once it's listening on the LAN. */
export function startLanServer(opts: LanServerOptions): Promise<LanServer> {
  const attempts = new Map<string, { fails: number; blockedUntil: number }>();

  const server = createServer((req, res) => {
    const cors = corsHeaders(req);
    const send = (status: number, body: unknown): void => {
      res.writeHead(status, { "content-type": "application/json", ...cors });
      res.end(JSON.stringify(body));
    };
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const ip = req.socket.remoteAddress ?? "unknown";

    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      res.end();
      return;
    }

    // Both endpoints are code-gated, so an unauthenticated scan can't even confirm
    // this is a DynastyAI server (it just gets a 401 like any other guess).
    if (url.pathname === "/api/health" || url.pathname === "/api/analyze") {
      const rec = attempts.get(ip);
      if (rec && rec.blockedUntil > Date.now()) {
        send(429, { error: "Too many attempts — wait a minute and try again." });
        return;
      }
      if (!authorize(codeFrom(req, url), opts.code)) {
        const fails = (rec?.fails ?? 0) + 1;
        attempts.set(ip, fails >= MAX_FAILS ? { fails: 0, blockedUntil: Date.now() + BLOCK_MS } : { fails, blockedUntil: 0 });
        send(401, { error: "Bad or missing access code." });
        return;
      }
      attempts.delete(ip); // a correct code clears the counter
      if (url.pathname === "/api/health") {
        send(200, { ok: true });
        return;
      }
      const fresh = url.searchParams.get("fresh") === "1"; // force a re-read + re-analysis
      opts
        .analyze(fresh)
        .then((data) => send(200, data))
        .catch((e) => send(503, { error: e instanceof Error ? e.message : "No save loaded on the PC yet." }));
      return;
    }
    send(404, { error: "Not found" });
  });

  const ip = pickLanIp(networkInterfaces());
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.apiPort, "0.0.0.0", () => {
      resolve({ code: opts.code, ip, port: opts.apiPort, stop: () => server.close() });
    });
  });
}
