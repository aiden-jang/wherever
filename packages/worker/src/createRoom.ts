import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { SessionFilters } from "@wherever/shared";
import { hostCredentialSchema } from "@wherever/shared/schemas";
import { generateSessionCode } from "./code.js";
import { sessions } from "./db/schema.js";
import type { Env } from "./env.js";
import type { SessionMeta } from "./roomState.js";
import { SESSION_TTL_MS } from "./sessionRetention.js";

// A fresh creator credential identifies one submission. Never put the credential itself in D1.
async function reservationId(clientId: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clientId));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function createRoom(
  env: Env,
  clientId: string,
  filters: SessionFilters,
  mint = generateSessionCode,
): Promise<string | null> {
  const db = drizzle(env.DB);
  const id = await reservationId(clientId);
  const fields = { code: sessions.code, createdAt: sessions.createdAt };
  for (let attempt = 0; attempt < 3; attempt++) {
    const [inserted] = await db
      .insert(sessions)
      .values({
        id,
        code: mint(),
        filters: "{}",
      })
      .onConflictDoNothing()
      .returning(fields);
    const row = inserted ?? (await db.select(fields).from(sessions).where(eq(sessions.id, id)).get());
    if (!row) continue;
    const { code, createdAt } = row;
    if (createdAt.getTime() + SESSION_TTL_MS <= Date.now()) return null;
    const room = env.SESSION_ROOM.get(env.SESSION_ROOM.idFromName(code));
    // A lost RPC reply is ambiguous. Leave the reservation for a retry or the expiry sweep.
    if (
      await room.initialize(
        { code, status: "lobby", voteMode: "majority", filters },
        createdAt.getTime(),
        clientId,
        id,
      )
    )
      return code;
    await db.delete(sessions).where(and(eq(sessions.id, id), eq(sessions.code, code)));
  }
  return null;
}

export async function initializeRoom(
  storage: DurableObjectStorage,
  meta: SessionMeta,
  createdAt: number,
  clientId: string,
  id?: string,
): Promise<boolean> {
  if (!hostCredentialSchema.safeParse(clientId).success) return false;
  const expiresAt = createdAt + SESSION_TTL_MS;
  return storage.transaction(async (transaction) => {
    if (expiresAt <= Date.now() || (await transaction.get("expired"))) return false;
    if (await transaction.get("meta")) return Boolean(id && (await transaction.get("reservationId")) === id);
    const hostId = crypto.randomUUID();
    await transaction.put({
      meta,
      expiresAt,
      hostId,
      reservationId: id ?? null,
      clientMap: { [clientId]: { participantId: hostId, isHost: true } },
    });
    await transaction.setAlarm(expiresAt);
    return true;
  });
}
