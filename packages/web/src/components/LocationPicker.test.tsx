import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@wherever/shared";
import { LocationPicker } from "./LocationPicker.js";
import { geocode } from "../api.js";
vi.mock("../api.js", () => ({ geocode: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
describe("location search", () => {
  it("keeps Near me accessible when switching from a neighborhood to device coordinates", () => {
    const position = { lat: 40.72, lng: -74 };
    const initial = { ...DEFAULT_FILTERS, area: "west-village" };
    const onChange = vi.fn();
    const view = render(<LocationPicker filters={initial} deviceLocation={position} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Near me", pressed: false }));
    const selected = { ...DEFAULT_FILTERS, ...position, area: undefined, locationLabel: undefined };
    expect(onChange).toHaveBeenCalledWith(selected);
    view.rerender(<LocationPicker filters={selected} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Near me", pressed: true })).toBeTruthy();
    expect(screen.queryByText("West Village")).toBeNull();
  });

  it("keeps the selected neighborhood collapsed and closes the choices after a new selection", async () => {
    function Picker() {
      const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, area: "west-village" });
      return (
        <LocationPicker
          filters={filters}
          onChange={(next) => setFilters({ ...next, area: next.area ?? "" })}
        />
      );
    }
    render(<Picker />);
    const selected = screen.getByRole("button", { name: "NYC neighborhoods West Village" });
    expect(selected.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "NYC neighborhoods" })).toBeNull();
    fireEvent.click(selected);
    fireEvent.click(screen.getByRole("button", { name: "Williamsburg" }));
    const updated = screen.getByRole("button", { name: "NYC neighborhoods Williamsburg" });
    expect(updated.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "NYC neighborhoods" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(updated));
    fireEvent.click(updated);
    expect(screen.getByRole("button", { name: "Williamsburg" }).getAttribute("aria-pressed")).toBe("true");
  });
  it("distinguishes an unavailable search from a place with no matches", async () => {
    vi.mocked(geocode).mockRejectedValue(new Error("Location search is unavailable. Try again shortly."));
    render(<LocationPicker filters={DEFAULT_FILTERS} onChange={vi.fn()} />);
    fireEvent.change(screen.getByRole("textbox", { name: "ZIP code or town" }), {
      target: { value: "Denver" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Location search is unavailable");
  });

  it("keeps a newly typed query when the previous lookup finishes", async () => {
    let resolve!: (hit: { lat: number; lng: number; label: string }) => void;
    vi.mocked(geocode).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const onChange = vi.fn();
    render(<LocationPicker filters={DEFAULT_FILTERS} onChange={onChange} />);
    const field = screen.getByRole("textbox", { name: "ZIP code or town" });
    fireEvent.change(field, { target: { value: "Denver" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(field, { target: { value: "Boulder" } });
    await act(async () => resolve({ lat: 39.7, lng: -104.9, label: "Denver" }));
    expect(onChange).not.toHaveBeenCalled();
    expect((field as HTMLInputElement).value).toBe("Boulder");
    expect(screen.getByRole("button", { name: "Search" }).hasAttribute("disabled")).toBe(false);
  });

  it("retains dinner filters changed while a location lookup is pending", async () => {
    let resolve!: (hit: { lat: number; lng: number; label: string }) => void;
    vi.mocked(geocode).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const onChange = vi.fn();
    const view = render(<LocationPicker filters={DEFAULT_FILTERS} onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox", { name: "ZIP code or town" }), {
      target: { value: "Denver" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    view.rerender(
      <LocationPicker filters={{ ...DEFAULT_FILTERS, categories: ["pizza"] }} onChange={onChange} />,
    );
    await act(async () => resolve({ lat: 39.7, lng: -104.9, label: "Denver" }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ categories: ["pizza"], locationLabel: "Denver" }),
    );
  });

  it("pauses a delayed lookup while exploring neighborhoods and keeps the typed town", async () => {
    let resolve!: (hit: { lat: number; lng: number; label: string }) => void;
    vi.mocked(geocode).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const onChange = vi.fn();
    render(<LocationPicker filters={DEFAULT_FILTERS} onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox", { name: "ZIP code or town" }), {
      target: { value: "Denver" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(screen.getByRole("button", { name: "Explore NYC" }));
    expect(vi.mocked(geocode).mock.calls[0]?.[1]?.aborted).toBe(true);
    await act(async () => resolve({ lat: 39.7, lng: -104.9, label: "Denver" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back to ZIP or town" }));
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "ZIP code or town" });
    expect(field.value).toBe("Denver");
    fireEvent.click(screen.getByRole("button", { name: "Explore NYC" }));
    fireEvent.click(screen.getByRole("button", { name: "Williamsburg" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ area: "williamsburg" }));
  });
});

it("clears the neighborhood highlight in a town draft, blocks continuing, and restores it on cancel", async () => {
  const onChange = vi.fn();
  const onStatus = vi.fn();
  render(
    <LocationPicker
      filters={{ ...DEFAULT_FILTERS, area: "west-village" }}
      onChange={onChange}
      onLocationStatusChange={onStatus}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Search by ZIP or town" }));
  expect(screen.queryByText("West Village")).toBeNull();
  expect(onStatus).toHaveBeenLastCalledWith("editing");
  const field = screen.getByRole("textbox", { name: "ZIP code or town" });
  await waitFor(() => expect(document.activeElement).toBe(field));
  fireEvent.change(field, { target: { value: "Denver" } });
  fireEvent.change(field, { target: { value: "" } });
  expect(onStatus).toHaveBeenLastCalledWith("editing");
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel location change" }));
  expect(screen.getByRole("button", { name: "NYC neighborhoods West Village" })).toBeTruthy();
  expect(onStatus).toHaveBeenLastCalledWith("idle");
});

it("replaces the old neighborhood only after the town is found", async () => {
  const onChange = vi.fn();
  const onStatus = vi.fn();
  vi.mocked(geocode).mockResolvedValue({ lat: 39.7, lng: -104.9, label: "Denver, CO" });
  render(
    <LocationPicker
      filters={{ ...DEFAULT_FILTERS, area: "west-village" }}
      onChange={onChange}
      onLocationStatusChange={onStatus}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Search by ZIP or town" }));
  fireEvent.change(screen.getByRole("textbox", { name: "ZIP code or town" }), {
    target: { value: "Denver" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() =>
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ area: undefined, locationLabel: "Denver, CO" }),
    ),
  );
  expect(onStatus).toHaveBeenLastCalledWith("idle");
});
