import { test, expect, createRoom } from "./fixtures.js";

test("a retry after losing the creation response opens the original room as host", async ({ page }) => {
  const codes: string[] = [];
  await page.route("**/api/sessions", async (route) => {
    const response = await route.fetch();
    codes.push((await response.json()).code);
    if (codes.length === 1) await route.abort();
    else await route.fulfill({ response });
  });
  await page.goto("/?new=1");
  await page.getByRole("textbox", { name: "Your name" }).fill("Alex");
  const create = page.getByRole("button", { name: "Create room", exact: true });
  await create.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await create.click();
  await expect(page.getByRole("button", { name: "Start swiping", exact: true })).toBeEnabled();
  expect(codes).toHaveLength(2);
  expect(codes[1]).toEqual(codes[0]);
  expect(page.url()).toContain(`/s/${codes[0]}`);
});

test("area edits are acknowledged without echoing coordinates to either participant", async ({
  page,
  context,
}) => {
  const guest = await context.newPage();
  const snapshots = [page, guest].map((tab) => {
    const received: Record<string, unknown>[] = [];
    tab.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        const message = JSON.parse(String(payload));
        if (message.type === "session_state") received.push(message.session.filters);
      }),
    );
    return received;
  });
  await page.route("**/api/geocode?*", (route) =>
    route.fulfill({ json: { lat: 39.733333, lng: -104.911111, label: "Denver, CO" } }),
  );
  const code = await createRoom(page);
  await guest.goto(`/s/${code}`);
  await guest.getByRole("textbox", { name: "Your name" }).fill("Sam");
  await guest.getByRole("button", { name: "Join room" }).press("Enter");
  await expect(page.getByText("2 people", { exact: true })).toBeVisible();
  await page.bringToFront();
  await page.getByRole("button", { name: "Change area", exact: true }).press("Enter");
  await page.getByRole("button", { name: "Change", exact: true }).press("Enter");
  await page.getByRole("textbox", { name: "ZIP code or town" }).fill("Denver");
  await page.getByRole("button", { name: "Search", exact: true }).press("Enter");
  await expect(guest.locator(".lobby-search")).toContainText("Denver, CO");
  const start = page.getByRole("button", { name: "Start swiping", exact: true });
  await expect(start).toBeEnabled();
  await page.getByRole("radio", { name: "3 mi", exact: true }).press("Space");
  await expect(guest.locator(".lobby-search")).toContainText("Denver, CO · 3 mi");
  await expect(start).toBeEnabled();
  await page.reload();
  await expect(page.locator(".lobby-search")).toContainText("Denver, CO · 3 mi");
  for (const received of snapshots) {
    expect(received).toContainEqual(expect.objectContaining({ locationLabel: "Denver, CO" }));
    for (const filters of received) {
      expect(filters).not.toHaveProperty("lat");
      expect(filters).not.toHaveProperty("lng");
    }
  }
});

test("public, invite and policy pages disallow embedding and suppress referrers", async ({ request }) => {
  for (const path of ["/", "/s/ABCDEF", "/privacy.html", "/share"]) {
    const response = await request.get(path);
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  }
});
