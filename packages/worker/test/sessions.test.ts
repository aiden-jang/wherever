import { exports as workers, env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { createExecutionContext, runInDurableObject } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import worker from "../src/index.js";
import type { SessionMeta } from "../src/roomState.js";
import { sessions } from "../src/db/schema.js";
import type { Env } from "../src/env.js";

// The test worker's bindings (local D1 + the Durable Objects), typed as the app's Env.
const testEnv = env as unknown as Env;
const BASE = "https://wherever.test";

const validBody = () => ({
  displayName: "Alex",
  clientId: crypto.randomUUID(),
  filters: { radiusMeters: 5000, maxPriceTier: 3, categories: ["pizza"] },
});

async function createSession(body: unknown = validBody()): Promise<Response> {
  return workers.default.fetch(`${BASE}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/sessions", () => {
  it("creates a session end to end: mints a 6-char code, persists it to D1, seeds the room", async () => {
    const res = await createSession();
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(code).toHaveLength(6);

    const row = await drizzle(testEnv.DB).select().from(sessions).where(eq(sessions.code, code)).get();
    expect(row).toBeTruthy();
    expect(row!.status).toBe("lobby");
    const room = testEnv.SESSION_ROOM.get(testEnv.SESSION_ROOM.idFromName(code));
    await runInDurableObject(room, async (_, state) => {
      expect((await state.storage.get<SessionMeta>("meta"))?.filters.categories).toEqual(["pizza"]);
    });
  });

  it("keeps location and credentials out of D1 and handles simultaneous retries once", async () => {
    const body = validBody();
    const request = {
      ...body,
      filters: { ...body.filters, lat: 42.321, lng: -71.123, locationLabel: "Synthetic town" },
    };
    const results = await Promise.all([createSession(request), createSession(request)]);
    const codes = await Promise.all(
      results.map(async (res) => ((await res.json()) as { code: string }).code),
    );
    expect(codes[0]).toHaveLength(6);
    expect(codes[1]).toEqual(codes[0]);
    const rows = await drizzle(testEnv.DB).select().from(sessions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.filters).toBe("{}");
    expect(JSON.stringify(rows)).not.toContain(body.clientId);
  });

  it.each(["before", "after"])("recovers a lost response %s room initialization", async (when) => {
    const body = validBody();
    const rooms = testEnv.SESSION_ROOM;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = {
      ...testEnv,
      SESSION_ROOM: {
        idFromName: (code: string) => rooms.idFromName(code),
        get: (id: DurableObjectId) => ({
          initialize: async (...args: Parameters<ReturnType<typeof rooms.get>["initialize"]>) => {
            if (when === "after") await rooms.get(id).initialize(...args);
            throw new Error("PRIVATE RPC DATA");
          },
        }),
      },
    } as unknown as Env;
    try {
      const res = await worker.fetch(
        new Request(`${BASE}/api/sessions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        failing,
        createExecutionContext(),
      );
      expect(res.status).toBe(503);
      expect(JSON.stringify(error.mock.calls)).not.toContain("PRIVATE RPC DATA");
    } finally {
      error.mockRestore();
    }
    const db = drizzle(testEnv.DB);
    const [row] = await db.select().from(sessions).all();
    const room = rooms.get(rooms.idFromName(row!.code));
    const owner = () => runInDurableObject(room, async (_, state) => state.storage.get("hostId"));
    const first = await owner();
    expect(Boolean(first)).toBe(when === "after");
    expect(await (await createSession(body)).json()).toEqual({ code: row!.code });
    expect(await owner()).toBeTruthy();
    if (first) expect(await owner()).toBe(first);
    expect(await db.select().from(sessions).all()).toHaveLength(1);
  });

  it("rejects oversized submissions and incomplete centers before storing the room", async () => {
    const body = validBody();
    expect((await createSession({ ...body, padding: "x".repeat(20000) })).status).toBe(413);
    expect((await createSession({ ...body, filters: { ...body.filters, lat: 10 } })).status).toBe(400);
    expect(await drizzle(testEnv.DB).select().from(sessions).all()).toEqual([]);
  });

  it.each([undefined, "guessable"])(
    "requires a creator credential instead of assigning the first visitor (%s)",
    async (clientId) => {
      const response = await createSession({ ...validBody(), clientId });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Reload Wherever before creating a room." });
      expect(await drizzle(testEnv.DB).select().from(sessions).all()).toEqual([]);
    },
  );

  it("rejects an invalid body with 400", async () => {
    expect((await createSession({ displayName: "", filters: {} })).status).toBe(400);
    expect((await createSession(null)).status).toBe(400);
  });

  it("rate-limits repeated creates from one IP with 429", async () => {
    let saw429 = false;
    for (let i = 0; i < 14; i++) {
      if ((await createSession()).status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});

describe("GET /api/health", () => {
  it("reports ok and the configured source", async () => {
    const res = await workers.default.fetch(`${BASE}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; source: string };
    expect(body.ok).toBe(true);
    expect(body.source).toBe("mock");
  });
});
