import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/password";

describe("password hashing", () => {
  it("verifies the correct password", async () => {
    const stored = await hashPassword("correct horse 42");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse 42", stored)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const stored = await hashPassword("correct horse 42");
    expect(await verifyPassword("correct horse 43", stored)).toBe(false);
  });

  it("salts every hash differently", async () => {
    const a = await hashPassword("same-password-1");
    const b = await hashPassword("same-password-1");
    expect(a).not.toBe(b);
    expect(await verifyPassword("same-password-1", a)).toBe(true);
    expect(await verifyPassword("same-password-1", b)).toBe(true);
  });

  it("rejects malformed stored hashes without throwing", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$1$2$3$4$5")).toBe(false);
    expect(await verifyPassword("x", "scrypt$notanumber$8$1$abc$def")).toBe(false);
    expect(await verifyPassword("x", "scrypt$16384$8$1$abc$")).toBe(false);
  });
});
