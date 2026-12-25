import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { gamehubPrisma?: PrismaClient };

export const db: PrismaClient = globalForPrisma.gamehubPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.gamehubPrisma = db;
