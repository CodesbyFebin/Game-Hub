import { describe, expect, it } from "vitest";
import { assertSameOrigin, clientIp, HttpError, readJsonBody } from "../src/lib/http";

function jsonRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body
  });
}

describe("readJsonBody", () => {
  it("parses a valid JSON body under the cap", async () => {
    await expect(readJsonBody(jsonRequest('{"a":1}'), 1024)).resolves.toEqual({ a: 1 });
  });

  it("rejects a body whose Content-Length is over the cap with 413", async () => {
    const req = jsonRequest(JSON.stringify({ pad: "x".repeat(2000) }), { "Content-Length": "2000" });
    await expect(readJsonBody(req, 100)).rejects.toMatchObject({ status: 413, code: "payload_too_large" });
  });

  it("rejects an oversized streamed body even without Content-Length", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(500)));
        controller.enqueue(new TextEncoder().encode("y".repeat(500)));
        controller.close();
      }
    });
    const req = new Request("http://localhost:3000/api/ai/chat", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    await expect(readJsonBody(req, 100)).rejects.toMatchObject({ status: 413 });
  });

  it("rejects invalid JSON with 400", async () => {
    await expect(readJsonBody(jsonRequest("{not json"), 1024)).rejects.toMatchObject({ status: 400, code: "invalid_json" });
  });

  it("rejects an empty body with 400", async () => {
    await expect(readJsonBody(jsonRequest(""), 1024)).rejects.toBeInstanceOf(HttpError);
  });
});

describe("clientIp", () => {
  it("uses the first X-Forwarded-For hop", () => {
    const req = new Request("http://localhost/", { headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" } });
    expect(clientIp(req)).toBe("203.0.113.9");
  });

  it("falls back to unknown", () => {
    expect(clientIp(new Request("http://localhost/"))).toBe("unknown");
  });
});

describe("assertSameOrigin", () => {
  it("allows a matching Origin", () => {
    const req = new Request("http://localhost:3000/api/x", { method: "POST", headers: { host: "localhost:3000", origin: "http://localhost:3000" } });
    expect(() => assertSameOrigin(req)).not.toThrow();
  });

  it("blocks a cross-site Origin with 403", () => {
    const req = new Request("http://localhost:3000/api/x", { method: "POST", headers: { host: "localhost:3000", origin: "https://evil.example" } });
    expect(() => assertSameOrigin(req)).toThrowError(HttpError);
    try { assertSameOrigin(req); } catch (e) { expect((e as HttpError).status).toBe(403); }
  });

  it("allows requests with no Origin header (non-browser clients)", () => {
    const req = new Request("http://localhost:3000/api/x", { method: "POST" });
    expect(() => assertSameOrigin(req)).not.toThrow();
  });
});
