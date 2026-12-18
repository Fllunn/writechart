import express from "express";
import request from "supertest";
import { describe, expect, test } from "vitest";
import { clientIp, createIpHasher } from "./client-ip.ts";

function appWithTrustProxy(trust: boolean) {
  const app = express();
  app.set("trust proxy", trust ? 1 : false);
  app.get("/ip", (req, res) => {
    res.json({ ip: clientIp(req) });
  });
  return app;
}

describe("clientIp", () => {
  test("behind a trusted proxy takes the address nginx appended", async () => {
    const res = await request(appWithTrustProxy(true))
      .get("/ip")
      .set("X-Forwarded-For", "198.51.100.7, 203.0.113.5");
    expect(res.body).toEqual({ ip: "203.0.113.5" });
  });

  test("without a proxy ignores X-Forwarded-For", async () => {
    const res = await request(appWithTrustProxy(false))
      .get("/ip")
      .set("X-Forwarded-For", "203.0.113.5");
    expect(res.body.ip).not.toBe("203.0.113.5");
    expect(res.body.ip).toMatch(/127\.0\.0\.1|::1/);
  });
});

describe("createIpHasher", () => {
  test("same IP and salt give the same hash without the IP itself", () => {
    const hash = createIpHasher(new Uint8Array(32));
    expect(hash("203.0.113.5")).toBe(hash("203.0.113.5"));
    expect(hash("203.0.113.5")).not.toBe(hash("203.0.113.6"));
    expect(hash("203.0.113.5")).toMatch(/^[0-9a-f]{16}$/);
    expect(hash("203.0.113.5")).not.toContain("203");
  });

  test("a new salt on restart gives another hash", () => {
    expect(createIpHasher()("203.0.113.5")).not.toBe(createIpHasher()("203.0.113.5"));
  });
});
