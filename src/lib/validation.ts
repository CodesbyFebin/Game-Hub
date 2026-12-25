import { z } from "zod";
import { AI_LIMITS } from "./env";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email({ message: "Enter a valid email address." }));

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(60),
  email,
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(200, "Password is too long.")
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Password must include a letter and a number.")
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200)
});

export const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(AI_LIMITS.maxMessageChars)
      })
    )
    .min(1, "Send at least one message.")
    .max(AI_LIMITS.maxMessages, `Send at most ${AI_LIMITS.maxMessages} messages.`)
    .refine((msgs) => msgs[msgs.length - 1]?.role === "user", "The last message must be from the user.")
});

export const gameIdSchema = z.object({ gameId: z.number().int().positive() });

export const rsvpSchema = z.object({ eventId: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/) });

export const messageSchema = z.object({
  channel: z.enum(["general", "game-chat", "clips-and-highlights", "builds-and-loadouts", "lfg-party"]),
  body: z.string().trim().min(1, "Message cannot be empty.").max(500, "Message is too long.")
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChatInput = z.infer<typeof chatSchema>;
export type MessageInput = z.infer<typeof messageSchema>;
