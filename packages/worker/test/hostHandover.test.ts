import { env, exports as workers } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import type { Env } from "../src/env.js";
import type { SessionMeta } from "../src/roomState.js";
import { describe, expect, it } from "vitest";
import type { ClientMessage, ServerMessage } from "@wherever/shared";

/*
 * The host closing their laptop, and somebody else ending up in charge.
 *
 * Host lives in three places at once — the `hostId` record, the `clientMap` a refresh returns to,
 * and every live socket's attachment — so a handover that moves two of the three leaves a room that
 * disagrees with itself about who can start the round. The grace window before any of it is what
 * stops a refresh from demoting anybody; the test config shrinks it from fifteen seconds to fifty
 * milliseconds so this runs rather than being skipped.
 */

const creatorId = crypto.randomUUID();
const BASE = "https://wherever.test";

async function join(code: string, displayName: string, clientId?: string) {
  const res = await workers.default.fetch(`${BASE}/ws/${code}`, { headers: { Upgrade: "websocket" } });
  const socket = res.webSocket!;
  socket.accept();
  const seen: ServerMessage[] = [];
  socket.addEventListener("message", (e) => {
    seen.push(JSON.parse(e.data as string) as ServerMessage);
  });
  const send = (msg: ClientMessage) => socket.send(JSON.stringify(msg));
  const until = async <T extends ServerMessage["type"]>(
    type: T,
    predicate: (msg: Extract<ServerMessage, { type: T }>) => boolean,
  ) => {
    for (let i = 0; i < 300; i += 1) {
      const hit = seen.filter((m) => m.type === type).find((m) => predicate(m as never));
      if (hit) return hit as Extract<ServerMessage, { type: T }>;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`no ${type} matched; saw ${seen.map((m) => m.type).join(", ")}`);
  };
  send({ type: "join", code, displayName, ...(clientId ? { clientId } : {}) });
  await until("identity", () => true);
  return { send, seen, until, close: () => socket.close() };
}

async function session(location = {}) {
  const res = await workers.default.fetch(`${BASE}/api/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientId: creatorId,
      displayName: "Alex",
      filters: { radiusMeters: 5000, maxPriceTier: 3, categories: [], ...location },
    }),
  });
  return ((await res.json()) as { code: string }).code;
}

const hostIn = (msg: Extract<ServerMessage, { type: "session_state" }>) =>
  msg.session.participants.find((p) => p.isHost)?.displayName ?? null;

describe("the host leaving", () => {
  it("keeps the private center through handover, edits, presets and reconnects", async () => {
    const center = { lat: 39.731234, lng: -104.912345 };
    const code = await session(center);
    const rooms = (env as unknown as Env).SESSION_ROOM;
    const stored = () =>
      runInDurableObject(
        rooms.get(rooms.idFromName(code)),
        async (_room, state) => (await state.storage.get<SessionMeta>("meta"))!.filters,
      );
    const owner = await join(code, "Alex", creatorId);
    const id = crypto.randomUUID();
    const guest = await join(code, "Sam", id);
    await guest.until("session_state", (m) => m.session.participants.length === 2);
    owner.close();
    const promoted = await guest.until("session_state", (m) => hostIn(m) === "Sam");
    const filters = promoted.session.filters;
    expect(filters).not.toHaveProperty("lat");
    expect(filters).not.toHaveProperty("lng");
    expect(filters.locationLabel).toBe("Selected area");
    guest.send({ type: "set_filters", filters: { ...filters, radiusMeters: 4800 } });
    await guest.until("session_state", (m) => m.session.filters.radiusMeters === 4800);
    expect(await stored()).toMatchObject({ ...center, radiusMeters: 4800 });
    guest.send({ type: "set_vibe", vibe: "quick" });
    const preset = await guest.until("session_state", (m) => m.session.filters.radiusMeters === 800);
    expect(await stored()).toMatchObject(center);
    const rejoined = await join(code, "Sam", id);
    const restored = await rejoined.until("session_state", () => true);
    expect(restored.session.filters).toEqual(preset.session.filters);
    const newCenter = { lat: 0, lng: -1, locationLabel: "New town" };
    rejoined.send({ type: "set_filters", filters: { ...filters, ...newCenter }, changeLocation: true });
    await rejoined.until("session_state", (m) => m.session.filters.locationLabel === "New town");
    guest.send({ type: "set_filters", filters: { ...filters, minRating: 3 }, changeLocation: false });
    await rejoined.until("session_state", (m) => m.session.filters.minRating === 3);
    expect(await stored()).toMatchObject(newCenter);
    rejoined.send({ type: "set_vibe", vibe: null });
    await rejoined.until("vibes", (m) => !m.counts.quick);
    expect(await stored()).toMatchObject(newCenter);
    rejoined.send({
      type: "set_filters",
      filters: { ...filters, area: "soho", locationLabel: undefined },
      changeLocation: true,
    });
    await rejoined.until("session_state", (m) => m.session.filters.area === "soho");
    expect(await stored()).not.toHaveProperty("lat");
    expect(await stored()).not.toHaveProperty("lng");
    for (const member of [owner, guest, rejoined]) {
      for (const message of member.seen) {
        if (message.type === "session_state") {
          expect(message.session.filters).not.toHaveProperty("lat");
          expect(message.session.filters).not.toHaveProperty("lng");
        }
      }
    }
    guest.close();
    rejoined.close();
  });

  it("hands the room to a guest with a valid host credential", async () => {
    const code = await session();
    const alex = await join(code, "Alex", creatorId);
    const legacy = await join(code, "Legacy", "guessable");
    const sam = await join(code, "Sam", crypto.randomUUID());
    expect(hostIn(await sam.until("session_state", (m) => m.session.participants.length === 3))).toBe("Alex");

    alex.close();

    const after = await sam.until("session_state", (m) => hostIn(m) === "Sam");
    expect(after.session.participants.find((p) => p.displayName === "Sam")?.isHost).toBe(true);
    legacy.close();
    sam.close();
  });

  /* The attachment is the copy the server trusts when a message arrives, so it has to move too. */
  it("lets the new host actually start the round", async () => {
    const code = await session();
    const alex = await join(code, "Alex", creatorId);
    const sam = await join(code, "Sam", crypto.randomUUID());
    await sam.until("session_state", (m) => m.session.participants.length === 2);

    alex.close();
    await sam.until("session_state", (m) => hostIn(m) === "Sam");

    sam.send({ type: "start_round" });
    const dealt = await sam.until("deck", () => true);
    expect(dealt.restaurants.length).toBeGreaterThan(0);
    expect(sam.seen.filter((m) => m.type === "error")).toHaveLength(0);
    sam.close();
  });

  /*
   * The two copies a live socket never reads. `hostId` and the `clientMap` only matter when somebody
   * comes back, so a handover that updates the attachments and nothing else looks perfect until the
   * first refresh, at which point the room has two hosts or none.
   */
  it("still agrees who the host is after everybody refreshes", async () => {
    const code = await session();
    const alexId = creatorId;
    const samId = crypto.randomUUID();
    const alex = await join(code, "Alex", alexId);
    const sam = await join(code, "Sam", samId);
    await sam.until("session_state", (m) => m.session.participants.length === 2);

    alex.close();
    await sam.until("session_state", (m) => hostIn(m) === "Sam");
    sam.close();

    // Both come back to the same room, in the order that would break it.
    const samAgain = await join(code, "Sam", samId);
    const alexAgain = await join(code, "Alex", alexId);

    const settled = await alexAgain.until("session_state", (m) => m.session.participants.length === 2);
    expect(hostIn(settled)).toBe("Sam");
    expect(settled.session.participants.filter((p) => p.isHost)).toHaveLength(1);

    // And the server agrees, not just the roster it drew.
    alexAgain.send({ type: "start_round" });
    const refused = await alexAgain.until("error", () => true);
    expect(refused.message).toMatch(/only the host/i);

    samAgain.close();
    alexAgain.close();
  });

  /* A second tab is the same person, which is what the shared clientId says; closing one is not
     leaving, and a grace window that opened here would demote somebody sitting right there. */
  it("does not demote a host who is still on another tab", async () => {
    const code = await session();
    const alexId = creatorId;
    const firstTab = await join(code, "Alex", alexId);
    const secondTab = await join(code, "Alex", alexId);
    const sam = await join(code, "Sam", crypto.randomUUID());
    await sam.until("session_state", (m) => m.session.participants.length === 2);

    firstTab.close();
    // Well past the shrunk grace window: a second tab means they never left.
    await new Promise((r) => setTimeout(r, 400));
    const states = sam.seen.filter((m) => m.type === "session_state");
    expect(hostIn(states[states.length - 1]!)).toBe("Alex");

    secondTab.close();
    sam.close();
  });
});
