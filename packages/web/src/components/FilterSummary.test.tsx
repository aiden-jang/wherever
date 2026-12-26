import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@wherever/shared";
import { FilterSummary } from "./FilterSummary.js";

afterEach(cleanup);

it("acknowledges a radius change when another host tab has changed the public area", () => {
  const onChange = vi.fn<NonNullable<React.ComponentProps<typeof FilterSummary>["onChange"]>>(() => true);
  const onSavingChange = vi.fn();
  const props = {
    editable: true,
    initiallyOpen: true,
    onChange,
    onSavingChange,
    locationStatus: "idle" as const,
    onLocationStatusChange: vi.fn(),
    vibeCounts: {},
  };
  const filters = { ...DEFAULT_FILTERS, radiusMeters: 800, locationLabel: "Selected area" };
  const { rerender } = render(<FilterSummary {...props} filters={filters} />);
  fireEvent.click(screen.getByRole("radio", { name: "3 mi" }));
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ locationLabel: "Selected area" }), false);
  expect(onSavingChange).toHaveBeenLastCalledWith(true);
  const [changed] = onChange.mock.calls[0]!;
  rerender(<FilterSummary {...props} filters={{ ...changed, locationLabel: "Denver, CO" }} />);
  expect(onSavingChange).toHaveBeenLastCalledWith(false);
  expect(screen.getByText(/Denver, CO · 3 mi/)).toBeTruthy();
});
