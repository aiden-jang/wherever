import QRCode from "qrcode";
import type { Restaurant } from "@wherever/shared";
import { mapsUrl } from "../components/DirectionsDialog.js";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const charactersOf = (text: string) => Array.from(segmenter.segment(text), ({ segment }) => segment);

const display = '"Bricolage Grotesque Variable", sans-serif';
const body = '"Inter Variable", sans-serif';
const ink = "#251b24";
const paper = "#fff7ec";
const peach = "#ff9a78";

function drawTicket(ctx: CanvasRenderingContext2D, hostPicked: boolean) {
  const gradient = ctx.createRadialGradient(0, 0, 50, 0, 0, 1350);
  gradient.addColorStop(0, "#4b2a30");
  gradient.addColorStop(1, "#211921");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1080, 1350);

  ctx.fillStyle = paper;
  ctx.font = `750 42px ${display}`;
  ctx.fillText("Wherever, Honestly", 72, 108);
  ctx.font = `800 105px ${display}`;
  ctx.fillText("Dinner is handled.", 67, 248, 942);
  ctx.strokeStyle = peach;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.stroke(new Path2D("M540 282 Q656 257 970 276 Q799 275 694 291"));
  ctx.fillStyle = "#ffda82";
  ctx.fill(
    new Path2D(
      "M941 49 Q944 91 976 94 Q946 97 941 138 Q936 98 906 94 Q936 90 941 49 M991 39 Q994 60 1009 62 Q994 64 991 85 Q989 64 973 62 Q989 59 991 39",
    ),
  );

  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.roundRect(60, 360, 960, 866, 42);
  ctx.moveTo(87, 866);
  ctx.arc(60, 866, 27, 0, 2 * Math.PI);
  ctx.moveTo(1047, 866);
  ctx.arc(1020, 866, 27, 0, 2 * Math.PI);
  ctx.save();
  ctx.clip(new Path2D("M60 360H1020V1226H60Z"));
  ctx.fill("evenodd");
  ctx.restore();
  ctx.strokeStyle = "#c6b7ac";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 14]);
  ctx.stroke(new Path2D("M106 866H974"));
  ctx.setLineDash([]);
  ctx.fillStyle = "#a43c24";
  ctx.font = `700 30px ${body}`;
  ctx.fillText(hostPicked ? "HOST’S PICK" : "GROUP PICK", 125, 467);

  ctx.save();
  ctx.translate(903, 445);
  ctx.scale(0.86, 0.86);
  ctx.rotate(-0.2);
  ctx.fillStyle = peach;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(-16, -8, 5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke(new Path2D("M10 -8h11M-18 9Q0 34 18 9"));
  ctx.restore();
}

function drawPlace(ctx: CanvasRenderingContext2D, restaurant: Pick<Restaurant, "name" | "address">) {
  ctx.fillStyle = ink;
  ctx.font = `800 84px ${display}`;
  let size = 84;
  let nameRows = wrap(ctx, restaurant.name, 836, 3);
  if (nameRows.length > 2) {
    size = 60;
    ctx.font = `800 ${size}px ${display}`;
    nameRows = wrap(ctx, restaurant.name, 836, 3);
  }
  ctx.font = `500 34px ${body}`;
  const addressRows = wrap(ctx, restaurant.address || "Scan for the location", 828, 3);
  const nameHeight = (nameRows.length - 1) * size;
  const addressHeight = (addressRows.length - 1) * 44;
  // Move long picks up so the address clears the perforation.
  const top = Math.min(606, 826 - nameHeight - 63 - addressHeight);
  ctx.font = `800 ${size}px ${display}`;
  nameRows.forEach((row, i) => ctx.fillText(row, 122, top + i * size));
  ctx.fillStyle = "#655361";
  ctx.font = `500 34px ${body}`;
  addressRows.forEach((row, i) => ctx.fillText(row, 126, top + nameHeight + 63 + i * 44));
}

export async function createDinnerImage(
  restaurant: Pick<Restaurant, "name" | "address" | "googleMapsUri">,
  hostPicked = false,
) {
  await Promise.allSettled([
    document.fonts.load(`800 105px ${display}`, "Dinner is handled. " + restaurant.name),
    document.fonts.load(`500 34px ${body}`, restaurant.address || "Scan for the location"),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image creation is unavailable.");
  drawTicket(ctx, hostPicked);
  drawPlace(ctx, restaurant);

  const code = await QRCode.toCanvas(mapsUrl(restaurant), {
    width: 280,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: ink, light: paper },
  });
  ctx.drawImage(code, 96, 904);
  ctx.fillStyle = ink;
  ctx.font = `750 50px ${display}`;
  ctx.fillText("Scan to open the map", 423, 1040, 540);
  ctx.font = `500 32px ${body}`;
  ctx.fillStyle = "#655361";
  ctx.fillText("See you there.", 425, 1098);
  ctx.fillStyle = paper;
  ctx.font = `500 31px ${body}`;
  ctx.fillText(hostPicked ? "The host chose this backup." : "A dinner plan. Finally.", 70, 1306);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Couldn’t create the image."))),
      "image/png",
    ),
  );
  const name =
    restaurant.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "dinner";
  return new File([blob], `wherever-${name}-${new Date().toISOString().slice(0, 10)}.png`, {
    type: "image/png",
  });
}

export async function saveDinnerImage(
  restaurant: Pick<Restaurant, "name" | "address" | "googleMapsUri">,
  hostPicked = false,
) {
  const file = await createDinnerImage(restaurant, hostPicked);
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.download = file.name;
  anchor.href = url;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const rows: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= width) {
      line = candidate;
      continue;
    }
    if (line) rows.push(line);
    line = "";
    for (const character of charactersOf(word)) {
      if (line && ctx.measureText(line + character).width > width) {
        rows.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line) rows.push(line);
  if (rows.length > max) {
    let last = rows[max - 1]!;
    while (ctx.measureText(last + "…").width > width) last = charactersOf(last).slice(0, -1).join("");
    rows[max - 1] = last.trimEnd() + "…";
  }
  return rows.slice(0, max);
}
