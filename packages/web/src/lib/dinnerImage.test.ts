import QRCode from "qrcode";
import { afterEach, expect, it, vi } from "vitest";
import { createDinnerImage } from "./dinnerImage.js";

vi.mock("qrcode", () => ({ default: { toCanvas: vi.fn(async () => document.createElement("canvas")) } }));

const fonts = Object.getOwnPropertyDescriptor(document, "fonts");
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  if (fonts) Object.defineProperty(document, "fonts", fonts);
  else Reflect.deleteProperty(document, "fonts");
});

function mockCanvas() {
  const fillText = vi.fn();
  const ctx = new Proxy(
    {
      fillText,
      measureText: (text: string) => ({ width: Array.from(text).length * 100 }),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
    },
    {
      get: (target, key) => Reflect.get(target, key) ?? (() => {}),
    },
  );
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [] } });
  vi.stubGlobal("Path2D", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) =>
    callback(new Blob(["png"], { type: "image/png" })),
  );
  return fillText.mock.calls;
}

it("keeps emoji together when restaurant names wrap on the plan image", async () => {
  const calls = mockCanvas();
  const googleMapsUri = "https://maps.google.com/?q=somewhere";
  const file = await createDinnerImage({
    name: "A".repeat(7) + "👩🏽‍💻" + "B".repeat(30),
    address: "Somewhere",
    googleMapsUri,
  });
  expect(file.type).toBe("image/png");
  const rows = calls.filter(([text]) => /^(A+$|👩|B+)/u.test(text));
  expect(rows[0]?.[0]).toBe("A".repeat(7));
  expect(rows[1]?.[0]).toMatch(/^👩🏽‍💻B+$/u);
  expect(rows[2]?.[0]).toMatch(/^B+…$/);
  expect(QRCode.toCanvas).toHaveBeenCalledWith(googleMapsUri, expect.objectContaining({ margin: 4 }));
});

it("fits a long host pick and address above the tear line and encodes the full location", async () => {
  const calls = mockCanvas();
  const name = "R".repeat(42);
  const address = "Z".repeat(45);
  await createDinnerImage({ name, address }, true);
  const lines = calls.filter(([text]) => /^[RZ]/.test(text));
  expect(lines).toHaveLength(6);
  expect(lines[3]?.[2]).toBeGreaterThan(lines[2]?.[2]);
  expect(lines[5]?.[2]).toBeLessThanOrEqual(826);
  expect(calls.some(([text]) => text === "HOST’S PICK")).toBe(true);
  expect(QRCode.toCanvas).toHaveBeenCalledWith(
    `https://www.google.com/maps/search/?api=1&query=${name}%20${address}`,
    expect.any(Object),
  );
});
