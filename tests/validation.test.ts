import { describe, expect, it } from "vitest";
import { chatSchema, loginSchema, messageSchema, registerSchema } from "../src/lib/validation";

describe("registerSchema", () => {
  it("accepts a valid sign-up and lowercases the email", () => {
    const r = registerSchema.safeParse({ name: "Alex Rivera", email: "Alex@Example.COM", password: "longpassword1" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("alex@example.com");
  });

  it("rejects short passwords, passwords without a digit, and bad emails", () => {
    expect(registerSchema.safeParse({ name: "Alex", email: "a@b.co", password: "short1" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Alex", email: "a@b.co", password: "onlyletters" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Alex", email: "not-an-email", password: "longpassword1" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "A", email: "a@b.co", password: "longpassword1" }).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("requires an email and a password", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
  });
});

describe("chatSchema", () => {
  it("accepts a short user turn", () => {
    expect(chatSchema.safeParse({ messages: [{ role: "user", content: "Best Elden Ring build?" }] }).success).toBe(true);
  });

  it("rejects an assistant-only turn, a system role, and overlong content", () => {
    expect(chatSchema.safeParse({ messages: [{ role: "assistant", content: "hi" }] }).success).toBe(false);
    expect(chatSchema.safeParse({ messages: [{ role: "system", content: "hi" }] }).success).toBe(false);
    expect(chatSchema.safeParse({ messages: [{ role: "user", content: "x".repeat(2001) }] }).success).toBe(false);
  });

  it("rejects more than 12 messages and an empty list", () => {
    const many = Array.from({ length: 13 }, () => ({ role: "user" as const, content: "hi" }));
    expect(chatSchema.safeParse({ messages: many }).success).toBe(false);
    expect(chatSchema.safeParse({ messages: [] }).success).toBe(false);
  });
});

describe("messageSchema", () => {
  it("accepts known channels and rejects unknown ones", () => {
    expect(messageSchema.safeParse({ channel: "general", body: "gg" }).success).toBe(true);
    expect(messageSchema.safeParse({ channel: "admin", body: "gg" }).success).toBe(false);
    expect(messageSchema.safeParse({ channel: "general", body: "" }).success).toBe(false);
    expect(messageSchema.safeParse({ channel: "general", body: "x".repeat(501) }).success).toBe(false);
  });
});
