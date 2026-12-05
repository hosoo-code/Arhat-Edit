export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Box extends Rect {
  score: number;
  /** Card is cut off by the screenshot edge */
  partial?: boolean;
}

export interface Img {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type CropPlatform = "android" | "ios";

export interface DetectOptions {
  /** 0 = conservative, 1 = balanced, 2 = aggressive */
  sensitivity: number;
  /** Selects platform-specific Collection screenshot geometry. */
  platform?: CropPlatform;
}

export type EngineName = "opencv" | "builtin";

export interface DetectResult {
  boxes: Box[];
  engine: EngineName;
  /** Human readable description of the winning strategy */
  strategy: string;
  /** 0..1 */
  confidence: number;
  notes: string[];
  width: number;
  height: number;
  ms: number;
}

export type WorkerRequest =
  | { type: "init" }
  | { type: "detect"; id: string; blob: Blob; options: DetectOptions };

export type WorkerResponse =
  | { type: "engine"; status: "loading" | "ready" | "unavailable"; detail?: string }
  | { type: "result"; id: string; result: DetectResult }
  | { type: "error"; id: string; message: string };
