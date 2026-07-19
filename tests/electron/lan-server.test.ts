import { describe, it, expect } from "vitest";
import { authorize, pickLanIp, isLanOrigin } from "../../electron/lan-server.js";

describe("authorize — the LAN access code", () => {
  it("accepts the exact code", () => {
    expect(authorize("SWORD-42", "SWORD-42")).toBe(true);
  });
  it("rejects a wrong code", () => {
    expect(authorize("nope", "SWORD-42")).toBe(false);
  });
  it("rejects a missing code", () => {
    expect(authorize(null, "SWORD-42")).toBe(false);
    expect(authorize(undefined, "SWORD-42")).toBe(false);
  });
  it("rejects everything when no code is configured (fail closed)", () => {
    expect(authorize("SWORD-42", "")).toBe(false);
  });
});

describe("pickLanIp — the PC's LAN address", () => {
  it("picks a private IPv4, skipping loopback and IPv6", () => {
    const ifaces = {
      lo: [{ family: "IPv4", address: "127.0.0.1", internal: true }],
      eth0: [
        { family: "IPv6", address: "fe80::1", internal: false },
        { family: "IPv4", address: "192.168.1.42", internal: false },
      ],
    };
    expect(pickLanIp(ifaces as never)).toBe("192.168.1.42");
  });

  it("prefers a 192.168 address over another non-internal IPv4 (e.g. a VPN range)", () => {
    const ifaces = {
      vpn: [{ family: "IPv4", address: "172.20.0.5", internal: false }],
      wifi: [{ family: "IPv4", address: "192.168.0.10", internal: false }],
    };
    expect(pickLanIp(ifaces as never)).toBe("192.168.0.10");
  });

  it("falls back to loopback when there is no external IPv4", () => {
    expect(pickLanIp({ lo: [{ family: "IPv4", address: "127.0.0.1", internal: true }] } as never)).toBe("127.0.0.1");
  });
});

describe("isLanOrigin — CORS gate", () => {
  it("allows LAN / loopback / mDNS origins (the phone UI the PC serves)", () => {
    expect(isLanOrigin("http://192.168.1.42:5174")).toBe(true);
    expect(isLanOrigin("http://10.0.0.5:5174")).toBe(true);
    expect(isLanOrigin("http://172.16.3.9:5174")).toBe(true);
    expect(isLanOrigin("http://127.0.0.1:5174")).toBe(true);
    expect(isLanOrigin("http://localhost:5174")).toBe(true);
    expect(isLanOrigin("http://my-pc.local:5174")).toBe(true);
  });
  it("blocks public web origins (the drive-by attacker's page)", () => {
    expect(isLanOrigin("https://evil.com")).toBe(false);
    expect(isLanOrigin("http://attacker.example.org")).toBe(false);
    expect(isLanOrigin("https://172.15.0.1")).toBe(false); // just outside the 172.16-31 private range
    expect(isLanOrigin("not a url")).toBe(false);
  });
});
