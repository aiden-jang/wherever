import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createSession, getLocation } from "../api.js";
import Landing from "./Landing.js";

vi.mock("../api.js", async (original) => ({
  ...(await original<typeof import("../api.js")>()),
  createSession: vi.fn().mockResolvedValue("ABCDEF"),
  getLocation: vi.fn(),
}));
vi.mock("../components/LandingPreview.js", () => ({ LandingPreview: () => null }));
beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function setup() {
  render(
    <MemoryRouter initialEntries={["/?new=1"]}>
      <Landing needsRoomReload={() => false} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Your name" }), { target: { value: "Alex" } });
}
it("shows the default area and creates without asking for location permission", async () => {
  setup();
  expect(getLocation).not.toHaveBeenCalled();
  const status = screen.getByRole("status");
  const create = screen.getByRole("button", { name: "Create room" });
  expect(status.textContent).toContain("Search area: New York City");
  expect(status.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(create);
  await waitFor(() =>
    expect(createSession).toHaveBeenCalledWith(
      "Alex",
      expect.objectContaining({ locationLabel: "New York City" }),
      expect.any(AbortSignal),
      expect.any(String),
    ),
  );
});
it("waits for an explicitly requested location before allowing creation", async () => {
  let resolve!: (position: { lat: number; lng: number }) => void;
  vi.mocked(getLocation).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  setup();
  fireEvent.click(screen.getByRole("button", { name: /Near me/ }));
  expect(getLocation).toHaveBeenCalledTimes(1);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Finding an area…" }).disabled).toBe(true);
  resolve({ lat: 42, lng: -71 });
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Create room" }).disabled).toBe(false),
  );
  expect(screen.getByRole("status").textContent).toContain("Search area: Current location");
  fireEvent.click(screen.getByRole("button", { name: "Create room" }));
  await waitFor(() =>
    expect(createSession).toHaveBeenCalledWith(
      "Alex",
      expect.objectContaining({ lat: 42, lng: -71 }),
      expect.any(AbortSignal),
      expect.any(String),
    ),
  );
});
it("updates the area above Create room when a neighborhood is selected and hides it during an unfinished search", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Explore NYC" }));
  fireEvent.click(screen.getByRole("button", { name: "West Village" }));
  expect(screen.getByRole("status").textContent).toBe("Search area: West Village");
  fireEvent.click(screen.getByRole("button", { name: "Search by ZIP or town" }));
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Create room" }).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Cancel location change" }));
  expect(screen.getByRole("status").textContent).toBe("Search area: West Village");
});
it("keeps the default available after denied permission and lets Near me retry", async () => {
  vi.mocked(getLocation).mockResolvedValueOnce(null).mockResolvedValueOnce({ lat: 42, lng: -71 });
  setup();
  const near = screen.getByRole("button", { name: /Near me/ });
  fireEvent.click(near);
  expect((await screen.findByRole("alert")).textContent).toContain("Your location is unavailable");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Create room" }).disabled).toBe(false);
  fireEvent.click(near);
  await waitFor(() => expect(near.getAttribute("aria-pressed")).toBe("true"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("reserves a fresh credential when the attempted creation changes", async () => {
  vi.mocked(createSession)
    .mockRejectedValueOnce(new Error("Interrupted"))
    .mockRejectedValueOnce(new Error("Interrupted"));
  setup();
  const submit = screen.getByRole("button", { name: "Create room" });
  fireEvent.click(submit);
  await screen.findByRole("alert");
  fireEvent.click(submit);
  await screen.findByRole("alert");
  fireEvent.change(screen.getByRole("textbox", { name: "Your name" }), { target: { value: "Sam" } });
  fireEvent.click(submit);
  await waitFor(() => expect(createSession).toHaveBeenCalledTimes(3));
  const [first, retry, changed] = vi.mocked(createSession).mock.calls.map((call) => call[3]);
  expect(first).toBeTruthy();
  expect(retry).toBe(first);
  expect(changed).not.toBe(first);
});

it("opens the join dialog from the landing page and restores focus to the trigger", async () => {
  render(
    <MemoryRouter>
      <Landing needsRoomReload={() => false} />
    </MemoryRouter>,
  );
  expect(screen.getByLabelText("How it works").id).toBe("how");
  const join = screen.getByText("Join with a code", { selector: "button" });
  fireEvent.click(join);
  const dialog = await screen.findByRole("dialog", { name: "Join a room" });
  expect(within(dialog).getByLabelText("Room code", { selector: "input" })).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(join));
  expect(dialog.isConnected).toBe(false);
});
