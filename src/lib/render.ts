import type { EditorState, TemplateConfig, SkinRow } from "@/lib/types";
import { prepareSource } from "./resample";

/* =========================================================================
   ARHAT EDIT — canvas showcase renderer
   -------------------------------------------------------------------------
   ONE renderer drives both the live preview and the final export, so what
   the user sees is exactly what is downloaded. Pure canvas 2D: no DOM
   rasterisation, no server round-trip, no stored images.
   ========================================================================= */

export type ImageLike = {
  width: number;
  height: number;
  /** CanvasImageSource */
  el: CanvasImageSource;
};

export type ImageResolver = (id: string | null | undefined) => ImageLike | null;

export type FitMode = "cover" | "contain";

export type RenderOptions = {
  state: EditorState;
  tpl: TemplateConfig;
  resolve: ImageResolver;
  fit?: FitMode;
  /** draw dashed placeholders for empty slots (off for the final export? no – kept) */
  showPlaceholders?: boolean;
  scale?: number;
};

/* ------------------------------ helpers ------------------------------- */

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  if (typeof (ctx as CanvasRenderingContext2D & { roundRect?: unknown }).roundRect === "function") {
    ctx.roundRect(x, y, w, h, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

function setFont(
  ctx: CanvasRenderingContext2D,
  family: string,
  size: number,
  weight: number | string = 600,
  spacing = 0,
) {
  ctx.font = `${weight} ${size}px ${family}`;
  type Sp = CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in ctx) (ctx as Sp).letterSpacing = `${spacing}px`;
}

function txt(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    family: string;
    size: number;
    weight?: number | string;
    color: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    spacing?: number;
    maxWidth?: number;
    upper?: boolean;
    shadow?: string;
  },
) {
  const value = opts.upper ? text.toUpperCase() : text;
  ctx.save();
  setFont(ctx, opts.family, opts.size, opts.weight ?? 600, opts.spacing ?? 0);
  ctx.fillStyle = opts.color;
  ctx.textAlign = opts.align ?? "left";
  ctx.textBaseline = opts.baseline ?? "alphabetic";
  if (opts.shadow) {
    ctx.shadowColor = opts.shadow;
    ctx.shadowBlur = opts.size * 0.5;
  }
  // shrink-to-fit instead of clipping
  let size = opts.size;
  if (opts.maxWidth) {
    while (size > 8 && ctx.measureText(value).width > opts.maxWidth) {
      size -= 1;
      setFont(ctx, opts.family, size, opts.weight ?? 600, opts.spacing ?? 0);
    }
  }
  ctx.fillText(value, x, y);
  ctx.restore();
  return size;
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  img: ImageLike,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  mode: FitMode,
  circle = false,
) {
  ctx.save();
  if (circle) {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else {
    rr(ctx, x, y, w, h, radius);
  }
  ctx.clip();
  const ir = img.width / img.height;
  const br = w / h;
  let dw: number, dh: number;
  if (mode === "cover" ? ir > br : ir < br) {
    dh = h;
    dw = h * ir;
  } else {
    dw = w;
    dh = w / ir;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // shrink in 2x steps first so detail survives (see lib/resample.ts)
  const k = ctx.getTransform().a || 1;
  ctx.drawImage(prepareSource(img.el, dw * k, dh * k), x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function lerpPanel(
  ctx: CanvasRenderingContext2D,
  tpl: TemplateConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  opts: { fill?: string; stroke?: string; strokeWidth?: number; glow?: boolean } = {},
) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = opts.fill ?? tpl.colors.panel;
  if (opts.glow && tpl.decor.glow) {
    ctx.shadowColor = tpl.colors.accent;
    ctx.shadowBlur = 26;
  }
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = opts.strokeWidth ?? 2;
  ctx.strokeStyle = opts.stroke ?? tpl.colors.stroke;
  ctx.stroke();
  ctx.restore();
}

function dashedSlot(
  ctx: CanvasRenderingContext2D,
  tpl: TemplateConfig,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  lines: string[],
  fontScale = 1,
) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = tpl.colors.slotFill;
  ctx.fill();
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = tpl.colors.stroke;
  ctx.stroke();
  ctx.restore();

  const size = Math.max(9, Math.min(26, Math.min(w / 8.5, h / 8)) * fontScale);
  const lineH = size * 1.32;
  const totalH = lines.length * lineH;
  let cy = y + h / 2 - totalH / 2 + lineH * 0.72;
  for (const line of lines) {
    txt(ctx, line, x + w / 2, cy, {
      family: tpl.typography.body,
      size,
      weight: 700,
      color: tpl.colors.placeholder,
      align: "center",
      spacing: 1,
      maxWidth: w - 14,
      upper: true,
    });
    cy += lineH;
  }
}

/* ---------------------------- row layout ------------------------------ */

export type RowLayout = {
  row: SkinRow;
  lines: number;
  perLine: number;
  cardW: number;
  cardH: number;
  gap: number;
  titleH: number;
  height: number;
};

/**
 * Auto-layout for a skin row. Cards in a row always share identical
 * dimensions; different rows are fully independent. If a row has so many
 * skins that cards would drop below `minCard`, the row wraps onto extra
 * lines instead of clipping or overflowing the template.
 */
export function layoutRow(row: SkinRow, tpl: TemplateConfig, innerW: number): RowLayout {
  const n = Math.max(1, row.slots.length);
  const titleH = tpl.skin.showRowTitles ? 46 : 0;
  let gap = tpl.skin.gap;
  const fit = (count: number, g: number) => (innerW - (count - 1) * g) / count;

  let perLine = n;
  let cardW = fit(n, gap);

  if (cardW < tpl.skin.minCard) {
    gap = Math.max(6, tpl.skin.gap - 6);
    cardW = fit(n, gap);
  }
  if (cardW < tpl.skin.minCard) {
    // wrap into balanced lines
    const maxPer = Math.max(1, Math.floor((innerW + gap) / (tpl.skin.minCard + gap)));
    const lines = Math.ceil(n / maxPer);
    perLine = Math.ceil(n / lines);
    cardW = fit(perLine, gap);
  }
  cardW = Math.min(cardW, tpl.skin.maxCard);
  const cardH = Math.round(cardW * tpl.skin.cardRatio);
  const lines = Math.ceil(n / perLine);
  const height = titleH + lines * cardH + (lines - 1) * gap;
  return { row, lines, perLine, cardW, cardH, gap, titleH, height };
}

export function skinTotal(state: EditorState) {
  return state.rows.reduce(
    (acc, r) => acc + r.slots.filter((s) => s.imageId).length,
    0,
  );
}

export type Layout = {
  width: number;
  height: number;
  header: { x: number; y: number; w: number; h: number };
  statsY: number;
  skinsY: number;
  rows: RowLayout[];
  innerW: number;
};

export function computeLayout(state: EditorState, tpl: TemplateConfig): Layout {
  const W = tpl.canvas.width;
  const P = tpl.canvas.padding;
  const innerW = W - P * 2 - 32; // 16px inner padding on both sides of the skin board
  const header = { x: P, y: P, w: W - P * 2, h: tpl.canvas.headerHeight };
  const statsEnabled = state.stats.filter((s) => s.enabled).length > 0;
  const statsY = header.y + header.h + tpl.canvas.sectionGap;
  const statsH = statsEnabled ? tpl.canvas.statRowHeight : 0;
  const skinsY = statsY + statsH + (statsEnabled ? tpl.canvas.sectionGap : 0);

  const rows = state.rows.map((r) => layoutRow(r, tpl, innerW));
  const board =
    rows.length > 0
      ? 74 + rows.reduce((a, r) => a + r.height, 0) + (rows.length - 1) * tpl.canvas.rowGap + 34
      : 150;

  const height = skinsY + board + P;
  return { width: W, height: Math.round(height), header, statsY, skinsY, rows, innerW };
}

/* ------------------------------ renderer ------------------------------ */

function infoValue(state: EditorState, id: string) {
  return state.info.find((f) => f.id === id);
}

export function renderShowcase(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  { state, tpl, resolve, fit = "cover", scale = 1 }: RenderOptions,
): Layout {
  const layout = computeLayout(state, tpl);
  const W = layout.width;
  const H = layout.height;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = (canvas as HTMLCanvasElement).getContext("2d") as CanvasRenderingContext2D;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const c = tpl.colors;
  const T = tpl.typography;
  const disp = T.display;
  const body = T.body;

  /* ---------- background ---------- */
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, c.bgFrom);
  bg.addColorStop(0.5, c.bgVia);
  bg.addColorStop(1, c.bgTo);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (tpl.decor.glow) {
    const g1 = ctx.createRadialGradient(W * 0.15, H * 0.08, 10, W * 0.15, H * 0.08, W * 0.55);
    g1.addColorStop(0, hexA(c.accent, 0.3));
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createRadialGradient(W * 0.88, H * 0.2, 10, W * 0.88, H * 0.2, W * 0.5);
    g2.addColorStop(0, hexA(c.accent2, 0.28));
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }

  if (tpl.decor.grid) {
    ctx.save();
    ctx.strokeStyle = hexA(c.text, 0.045);
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (tpl.decor.diagonalStripes) {
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 26;
    for (let i = -H; i < W; i += 120) {
      ctx.beginPath();
      ctx.moveTo(i, H);
      ctx.lineTo(i + H, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- header panel ---------- */
  const hx = layout.header.x;
  const hy = layout.header.y;
  const hw = layout.header.w;
  const hh = layout.header.h;
  lerpPanel(ctx, tpl, hx, hy, hw, hh, tpl.canvas.radius, {
    fill: c.panel,
    stroke: c.stroke,
    strokeWidth: 2,
  });

  // brand strip
  const brandH = 56;
  ctx.save();
  rr(ctx, hx, hy, hw, hh, tpl.canvas.radius);
  ctx.clip();
  const bs = ctx.createLinearGradient(hx, hy, hx + hw, hy);
  bs.addColorStop(0, hexA(c.accent, 0.35));
  bs.addColorStop(0.5, hexA(c.accent2, 0.28));
  bs.addColorStop(1, hexA(c.accent3, 0.3));
  ctx.fillStyle = bs;
  ctx.fillRect(hx, hy, hw, brandH);
  ctx.restore();

  txt(ctx, "ARHAT EDIT", hx + 26, hy + brandH / 2 + 8, {
    family: disp,
    size: 26,
    weight: 700,
    color: c.text,
    spacing: 4,
    upper: true,
  });
  if (state.watermark) {
    txt(ctx, state.watermark, hx + hw - 26, hy + brandH / 2 + 7, {
      family: body,
      size: 20,
      weight: 600,
      color: hexA(c.text, 0.85),
      align: "right",
      spacing: 1.5,
      maxWidth: hw * 0.45,
    });
  }

  /* ---------- profile + recall slots ---------- */
  const slotTop = hy + brandH + 30;
  const slotH = Math.round(hh * 0.46);
  const pS = tpl.slots.profile;
  const rS = tpl.slots.recall;
  const pW = Math.round(hw * pS.w);
  const rW = Math.round(hw * rS.w);
  const pX = hx + Math.round(hw * pS.x);
  const rX = hx + Math.round(hw * rS.x);

  const drawSlot = (
    x: number,
    w: number,
    id: string | null,
    caption: string,
    placeholder: string[],
    circle = false,
  ) => {
    const img = resolve(id);
    if (img) {
      // frame
      lerpPanel(ctx, tpl, x - 6, slotTop - 6, w + 12, slotH + 12, pS.radius + 6, {
        fill: c.panelAlt,
        stroke: c.strokeStrong,
        strokeWidth: 3,
        glow: true,
      });
      drawImageFitted(ctx, img, x, slotTop, w, slotH, pS.radius, fit, circle);
    } else {
      dashedSlot(ctx, tpl, x, slotTop, w, slotH, pS.radius, placeholder);
    }
    // caption chip
    const capW = w;
    const capY = slotTop + slotH + 12;
    lerpPanel(ctx, tpl, x, capY, capW, 40, 12, {
      fill: hexA(c.accent, 0.16),
      stroke: hexA(c.accent, 0.5),
      strokeWidth: 1.5,
    });
    txt(ctx, caption, x + capW / 2, capY + 27, {
      family: disp,
      size: 22,
      weight: 700,
      color: c.text,
      align: "center",
      spacing: 3,
      maxWidth: capW - 16,
      upper: true,
    });
  };

  drawSlot(pX, pW, state.profileImageId, "PROFILE", ["PROFILE", "ЗУРАГ ОРУУЛАХ"], pS.shape === "circle");
  drawSlot(rX, rW, state.recallImageId, "RECALL", ["RECALL", "ЗУРАГ ОРУУЛАХ"]);

  /* ---------- centre column ---------- */
  const cx0 = pX + pW + 28;
  const cx1 = rX - 28;
  const cw = cx1 - cx0;
  const ccx = cx0 + cw / 2;
  let cy = slotTop + 4;

  const name = infoValue(state, "name");
  const level = infoValue(state, "level");
  const accId = infoValue(state, "account_id");
  const server = infoValue(state, "server_id");

  if (name?.enabled) {
    txt(ctx, name.value || "ACCOUNT NAME", ccx, cy + T.titleSize * 0.8, {
      family: disp,
      size: T.titleSize,
      weight: 700,
      color: c.text,
      align: "center",
      spacing: T.letterSpacing,
      maxWidth: cw,
      upper: T.uppercase,
      shadow: tpl.decor.glow ? hexA(c.accent, 0.9) : undefined,
    });
    cy += T.titleSize + 18;
  }

  // id / server / level pills
  const pills: string[] = [];
  if (accId?.enabled) pills.push(`ID ${accId.value || "—"}`);
  if (server?.enabled) pills.push(`SERVER ${server.value || "—"}`);
  if (level?.enabled) pills.push(`LEVEL ${level.value || "—"}`);
  if (pills.length) {
    const pillH = 46;
    const gap = 12;
    setFont(ctx, body, 22, 700, 1.5);
    const widths = pills.map((p) => ctx.measureText(p.toUpperCase()).width + 42);
    const total = widths.reduce((a, b) => a + b, 0) + gap * (pills.length - 1);
    let px = ccx - total / 2;
    pills.forEach((p, i) => {
      lerpPanel(ctx, tpl, px, cy, widths[i], pillH, pillH / 2, {
        fill: hexA(c.accent2, 0.2),
        stroke: hexA(c.accent2, 0.6),
        strokeWidth: 1.5,
      });
      txt(ctx, p, px + widths[i] / 2, cy + pillH / 2 + 8, {
        family: body,
        size: 22,
        weight: 700,
        color: c.text,
        align: "center",
        spacing: 1.5,
        upper: true,
      });
      px += widths[i] + gap;
    });
    cy += pillH + 18;
  }

  // rank boxes
  const rankIds = ["current_rank", "highest_rank"];
  const ranks = rankIds.map((id) => infoValue(state, id)).filter((f) => f?.enabled) as NonNullable<
    ReturnType<typeof infoValue>
  >[];
  if (ranks.length) {
    const gap = 16;
    const bw = (cw - gap * (ranks.length - 1)) / ranks.length;
    const bh = 96;
    ranks.forEach((f, i) => {
      const x = cx0 + i * (bw + gap);
      lerpPanel(ctx, tpl, x, cy, bw, bh, 18, { fill: c.panelAlt, stroke: c.stroke });
      const bar = ctx.createLinearGradient(x, cy, x + bw, cy);
      bar.addColorStop(0, hexA(c.accent, 0.9));
      bar.addColorStop(1, hexA(c.accent2, 0.9));
      ctx.fillStyle = bar;
      rr(ctx, x + 14, cy + 12, 5, bh - 24, 3);
      ctx.fill();
      txt(ctx, f.label, x + 30, cy + 36, {
        family: body,
        size: T.labelSize,
        weight: 700,
        color: c.textDim,
        spacing: 2,
        maxWidth: bw - 44,
        upper: true,
      });
      txt(ctx, f.value || "—", x + 30, cy + 76, {
        family: disp,
        size: T.valueSize,
        weight: 700,
        color: c.accent3,
        spacing: 1,
        maxWidth: bw - 44,
        upper: true,
      });
    });
    cy += bh + 16;
  }

  // medal / achievement grid
  const medalIds = ["mythic_medal", "nations_pride", "seasonal_champion", "mcl_champion", "extra_1", "extra_2"];
  const medals = medalIds
    .map((id) => infoValue(state, id))
    .filter((f) => f?.enabled) as NonNullable<ReturnType<typeof infoValue>>[];
  if (medals.length) {
    const per = medals.length <= 2 ? medals.length : medals.length <= 4 ? 2 : 3;
    const gap = 14;
    const bw = (cw - gap * (per - 1)) / per;
    const bh = 74;
    medals.forEach((f, i) => {
      const row = Math.floor(i / per);
      const col = i % per;
      const x = cx0 + col * (bw + gap);
      const y = cy + row * (bh + gap);
      lerpPanel(ctx, tpl, x, y, bw, bh, 16, {
        fill: hexA(c.accent3, 0.1),
        stroke: hexA(c.accent3, 0.42),
        strokeWidth: 1.5,
      });
      txt(ctx, f.label, x + bw / 2, y + 28, {
        family: body,
        size: 16,
        weight: 700,
        color: c.textDim,
        align: "center",
        spacing: 1.5,
        maxWidth: bw - 18,
        upper: true,
      });
      txt(ctx, f.value || "—", x + bw / 2, y + 58, {
        family: disp,
        size: 28,
        weight: 700,
        color: c.accent3,
        align: "center",
        spacing: 1,
        maxWidth: bw - 18,
        upper: true,
      });
    });
  }

  /* ---------- SKINS banner ---------- */
  const total = skinTotal(state);
  const bannerH = 78;
  const bannerY = hy + hh - bannerH - 26;
  const bannerX = hx + 26;
  const bannerW = hw - 52;
  const bgr = ctx.createLinearGradient(bannerX, bannerY, bannerX + bannerW, bannerY);
  bgr.addColorStop(0, hexA(c.accent, 0.85));
  bgr.addColorStop(0.5, hexA(c.accent2, 0.8));
  bgr.addColorStop(1, hexA(c.accent3, 0.8));
  ctx.save();
  rr(ctx, bannerX, bannerY, bannerW, bannerH, 18);
  ctx.fillStyle = tpl.decor.banner ? bgr : c.panelAlt;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = tpl.decor.banner ? hexA(c.text, 0.35) : c.stroke;
  ctx.stroke();
  ctx.restore();
  txt(ctx, `SKINS - ${total}`, bannerX + bannerW / 2, bannerY + bannerH / 2 + 15, {
    family: disp,
    size: 44,
    weight: 700,
    color: tpl.decor.banner ? "#0b0d16" : c.accent3,
    align: "center",
    spacing: 6,
    upper: true,
    maxWidth: bannerW - 40,
  });

  /* ---------- stat row ---------- */
  const stats = state.stats.filter((s) => s.enabled);
  if (stats.length) {
    const y = layout.statsY;
    const h = tpl.canvas.statRowHeight;
    const gap = 16;
    const per = Math.min(stats.length, stats.length <= 4 ? stats.length : Math.ceil(stats.length / Math.ceil(stats.length / 5)));
    const bw = (hw - gap * (per - 1)) / per;
    const rowsCount = Math.ceil(stats.length / per);
    const bh = (h - gap * (rowsCount - 1)) / rowsCount;
    stats.forEach((s, i) => {
      const rIdx = Math.floor(i / per);
      const cIdx = i % per;
      const x = hx + cIdx * (bw + gap);
      const yy = y + rIdx * (bh + gap);
      lerpPanel(ctx, tpl, x, yy, bw, bh, 20, { fill: c.panel, stroke: c.stroke });
      const strip = ctx.createLinearGradient(x, yy, x + bw, yy);
      strip.addColorStop(0, hexA(c.accent, 0.85));
      strip.addColorStop(1, hexA(c.accent2, 0.2));
      ctx.fillStyle = strip;
      rr(ctx, x, yy, bw, 5, 3);
      ctx.fill();
      txt(ctx, s.label, x + bw / 2, yy + bh * 0.42, {
        family: body,
        size: 18,
        weight: 700,
        color: c.textDim,
        align: "center",
        spacing: 2,
        maxWidth: bw - 20,
        upper: true,
      });
      txt(ctx, s.value || "—", x + bw / 2, yy + bh * 0.8, {
        family: disp,
        size: 36,
        weight: 700,
        color: c.text,
        align: "center",
        spacing: 1,
        maxWidth: bw - 20,
        upper: true,
      });
    });
  }

  /* ---------- skin board ---------- */
  const boardX = hx;
  const boardY = layout.skinsY;
  const boardW = hw;
  const boardH = H - boardY - tpl.canvas.padding;
  lerpPanel(ctx, tpl, boardX, boardY, boardW, boardH, tpl.canvas.radius, {
    fill: c.panel,
    stroke: c.stroke,
  });

  // board header
  txt(ctx, "SKIN COLLECTION", boardX + 26, boardY + 46, {
    family: disp,
    size: 30,
    weight: 700,
    color: c.text,
    spacing: 4,
    upper: true,
  });
  txt(ctx, `${total} SKIN`, boardX + boardW - 26, boardY + 46, {
    family: body,
    size: 22,
    weight: 700,
    color: c.accent3,
    align: "right",
    spacing: 2,
    upper: true,
  });

  let ry = boardY + 74;
  const innerX = boardX + 16;

  if (layout.rows.length === 0) {
    dashedSlot(ctx, tpl, innerX, ry, layout.innerW, 90, 18, ["МӨР НЭМЭЭГҮЙ БАЙНА"]);
  }

  layout.rows.forEach((rl) => {
    const { row, cardW, cardH, gap, perLine, titleH } = rl;
    if (titleH > 0) {
      const filled = row.slots.filter((s) => s.imageId).length;
      txt(ctx, row.title || "SKIN ROW", innerX + 4, ry + 30, {
        family: body,
        size: 21,
        weight: 700,
        color: c.textDim,
        spacing: 2.5,
        maxWidth: layout.innerW - 160,
        upper: true,
      });
      txt(ctx, `${filled}/${row.slots.length}`, innerX + layout.innerW - 4, ry + 30, {
        family: body,
        size: 19,
        weight: 700,
        color: hexA(c.text, 0.6),
        align: "right",
        spacing: 1.5,
      });
      ctx.save();
      ctx.strokeStyle = hexA(c.text, 0.09);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, ry + 40);
      ctx.lineTo(innerX + layout.innerW, ry + 40);
      ctx.stroke();
      ctx.restore();
    }
    const gridTop = ry + titleH;
    row.slots.forEach((slot, i) => {
      const line = Math.floor(i / perLine);
      const col = i % perLine;
      const countInLine = Math.min(perLine, row.slots.length - line * perLine);
      const lineW = countInLine * cardW + (countInLine - 1) * gap;
      const startX = innerX + (layout.innerW - lineW) / 2;
      const x = startX + col * (cardW + gap);
      const y = gridTop + line * (cardH + gap);
      const img = resolve(slot.imageId);
      if (img) {
        ctx.save();
        rr(ctx, x, y, cardW, cardH, tpl.skin.cardRadius);
        ctx.fillStyle = c.slotFill;
        ctx.fill();
        ctx.restore();
        drawImageFitted(ctx, img, x, y, cardW, cardH, tpl.skin.cardRadius, fit);
        ctx.save();
        rr(ctx, x, y, cardW, cardH, tpl.skin.cardRadius);
        ctx.lineWidth = tpl.skin.borderWidth;
        const bstroke = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
        bstroke.addColorStop(0, hexA(c.accent, 0.9));
        bstroke.addColorStop(1, hexA(c.accent2, 0.9));
        ctx.strokeStyle = bstroke;
        ctx.stroke();
        ctx.restore();
        if (tpl.skin.numbering && cardW > 60) {
          const badge = 26;
          ctx.save();
          rr(ctx, x + 6, y + 6, badge, badge * 0.72, 6);
          ctx.fillStyle = hexA("#000000", 0.55);
          ctx.fill();
          ctx.restore();
          txt(ctx, String(i + 1), x + 6 + badge / 2, y + 6 + badge * 0.55, {
            family: body,
            size: 13,
            weight: 700,
            color: c.text,
            align: "center",
          });
        }
      } else {
        const small = cardW < 96;
        const lines = state.showEmptyPlaceholders
          ? small
            ? ["+", "SKIN"]
            : ["+", "SKIN", "ЗУРАГ ОРУУЛАХ"]
          : small
            ? ["НЭМЭЭГҮЙ"]
            : ["НЭМЭЭГҮЙ", "ХООСОН БАЙНА"];
        dashedSlot(ctx, tpl, x, y, cardW, cardH, tpl.skin.cardRadius, lines, small ? 1.15 : 1);
      }
    });
    ry += rl.height + tpl.canvas.rowGap;
  });

  /* ---------- footer note ---------- */
  txt(ctx, "MADE WITH ARHAT EDIT", W / 2, H - tpl.canvas.padding / 2 - 2, {
    family: body,
    size: 15,
    weight: 600,
    color: hexA(c.text, 0.35),
    align: "center",
    spacing: 4,
    upper: true,
  });

  if (tpl.decor.corners) {
    ctx.save();
    ctx.strokeStyle = hexA(c.accent, 0.7);
    ctx.lineWidth = 4;
    const L = 46;
    const off = 18;
    const corners: [number, number, number, number][] = [
      [off, off, 1, 1],
      [W - off, off, -1, 1],
      [off, H - off, 1, -1],
      [W - off, H - off, -1, -1],
    ];
    corners.forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * L, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * L);
      ctx.stroke();
    });
    ctx.restore();
  }

  return layout;
}

/* --------------------------- colour helper ---------------------------- */

export function hexA(color: string, alpha: number) {
  if (color.startsWith("rgba")) return color;
  if (color.startsWith("rgb(")) return color.replace("rgb(", "rgba(").replace(")", `,${alpha})`);
  const h = color.replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
