/* Dev-only visual QA: renders the showcase to a PNG with @napi-rs/canvas. */
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { renderShowcase } from "../src/lib/render";
import { defaultState, makeRow } from "../src/lib/defaults";
import { TEMPLATES } from "../src/templates";

async function solid(w: number, h: number, hue: number) {
  const c = createCanvas(w, h);
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue},70%,45%)`);
  g.addColorStop(1, `hsl(${(hue + 60) % 360},70%,25%)`);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.fillStyle = "rgba(255,255,255,.85)";
  x.font = "bold 40px sans-serif";
  x.textAlign = "center";
  x.fillText("IMG", w / 2, h / 2);
  const img = await loadImage(c.toBuffer("image/png"));
  return { width: w, height: h, el: img as unknown as CanvasImageSource };
}

const tplId = process.argv[3] || TEMPLATES[0].id;
const state = defaultState();
state.templateId = tplId;
const preset = process.argv[4] || "mix";
state.rows =
  preset === "heavy"
    ? [makeRow(7, "EPIC"), makeRow(12, "LEGEND"), makeRow(20, "COLLECTOR"), makeRow(34, "SPECIAL"), makeRow(30, "PAINTED"), makeRow(15, "STARLIGHT")]
    : preset === "empty"
      ? [makeRow(7, "EPIC SKINS"), makeRow(12, "LEGEND")]
      : [makeRow(7, "EPIC SKINS"), makeRow(12, "LEGEND"), makeRow(20, "COLLECTOR"), makeRow(9, "SPECIAL")];
const imgs: Record<string, any> = {};
if (preset !== "empty") state.profileImageId = "p";
imgs.p = await solid(600, 800, 210);
if (preset !== "empty") state.recallImageId = "r";
imgs.r = await solid(800, 800, 300);
for (const [ri, row] of state.rows.entries()) {
  if (preset === "empty") break;
  for (const [i, s] of row.slots.entries()) {
    if (ri === 3 && i > 4) continue; // leave some empty
    s.imageId = `s${ri}_${i}`;
    imgs[s.imageId] = await solid(400, 540, (ri * 60 + i * 17) % 360);
  }
}

const canvas = createCanvas(10, 10) as unknown as HTMLCanvasElement;
const tpl = TEMPLATES.find((t) => t.id === tplId)!;
renderShowcase(canvas, { state, tpl, resolve: (id) => (id ? imgs[id] ?? null : null), scale: 1 });
const out = process.argv[2] || "/tmp/preview.png";
writeFileSync(out, (canvas as unknown as { toBuffer: (t: string) => Buffer }).toBuffer("image/png"));
console.log("wrote", out, canvas.width, "x", canvas.height);
