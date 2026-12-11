import type { Rect } from "../cv/types";

/** profile / collection / favorite are the three header sections; "skin" is the bottom skin row. */
export type Category = "profile" | "collection" | "favorite" | "skin";

export const SECTIONS: Category[] = ["profile", "collection", "favorite"];
export const CATEGORIES: Category[] = ["profile", "collection", "favorite", "skin"];

export const CATEGORY_LABEL: Record<Category, string> = {
  profile: "Profile",
  collection: "Collection",
  favorite: "Favorite",
  skin: "Skin",
};

export const SLOT_COUNTS: Record<Category, number> = {
  // Upper limits only: the template shows the filled cards plus one "+ ADD" slot.
  // Profile: 0 = full-size artwork, 1-3 = Recall thumbnails, 4 = name strip (Canva overlays).
  profile: 5,
  collection: 1,
  // Favorite: 0 = full-size artwork, 1 = hero card overlay (Canva).
  favorite: 2,
  skin: 300,
};

export interface Skin {
  id: string;
  blob: Blob;
  url: string;
  hash: string;
  w: number;
  h: number;
  source?: string;
}

export interface Det {
  id: string;
  shotId: string;
  /** detected / hand drawn boundary (original screenshot pixels) */
  base: Rect;
  /** boundary after padding is applied */
  rect: Rect;
  /** user edited – padding changes no longer touch it */
  manual: boolean;
  selected: boolean;
  partial: boolean;
  duplicate: boolean;
  /** already inserted into the editor */
  added: boolean;
  score: number;
  blob?: Blob;
  url?: string;
  hash?: string;
  w?: number;
  h?: number;
}

export type ShotStatus = "idle" | "queued" | "processing" | "done" | "error";

export interface Shot {
  id: string;
  name: string;
  size: number;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  include: boolean;
  status: ShotStatus;
  error?: string;
  engine?: string;
  strategy?: string;
  confidence?: number;
  notes: string[];
  ms?: number;
  dets: Det[];
}

export interface Slots {
  profile: (string | null)[];
  collection: (string | null)[];
  favorite: (string | null)[];
  skin: (string | null)[];
}

export interface ProfileInfo {
  name: string;
  playerId: string;
  server: string;
  tagline: string;
}
