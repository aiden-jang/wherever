import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@wherever/shared";
import { createRoom } from "../src/createRoom.js";
import type { Env } from "../src/env.js";
import { sessions } from "../src/db/schema.js";

const bindings = env as unknown as Env;

it("retries both reserved and previously expired codes without touching the existing reservation", async () => {
  const first = await createRoom(bindings, crypto.randomUUID(), DEFAULT_FILTERS, () => "ABCDEF");
  expect(first).toBe("ABCDEF");
  const rooms = bindings.SESSION_ROOM;
  await rooms.get(rooms.idFromName("BCDEFG")).expire("BCDEFG");
  const codes = ["ABCDEF", "BCDEFG", "CDEFGH"];
  const fresh = await createRoom(bindings, crypto.randomUUID(), DEFAULT_FILTERS, () => codes.shift()!);
  expect(fresh).toBe("CDEFGH");
  expect((await drizzle(bindings.DB).select().from(sessions)).map((s) => s.code).sort()).toEqual([
    "ABCDEF",
    "CDEFGH",
  ]);
});

it("bounds repeated conflicts and never adopts another creator's room", async () => {
  const mint = vi.fn(() => "ABCDEF");
  await createRoom(bindings, crypto.randomUUID(), DEFAULT_FILTERS, mint);
  mint.mockClear();
  expect(await createRoom(bindings, crypto.randomUUID(), DEFAULT_FILTERS, mint)).toBeNull();
  expect(mint).toHaveBeenCalledTimes(3);
  expect(await drizzle(bindings.DB).select().from(sessions)).toHaveLength(1);
});
