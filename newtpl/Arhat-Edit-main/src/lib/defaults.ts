import type { EditorState, InfoField, SkinRow, StatField } from "@/lib/types";
import { DEFAULT_TEMPLATE_ID } from "@/templates";

export function uid(prefix = "id") {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const DEFAULT_INFO: InfoField[] = [
  { id: "name", label: "Аккаунт нэр", value: "ARHAT GAMING", enabled: true },
  { id: "account_id", label: "Account ID", value: "123456789", enabled: true },
  { id: "server_id", label: "Server ID", value: "2145", enabled: true },
  { id: "level", label: "Level", value: "78", enabled: true },
  { id: "current_rank", label: "Одоогийн зэрэг", value: "MYTHICAL GLORY", enabled: true },
  { id: "highest_rank", label: "Хамгийн өндөр зэрэг", value: "MYTHIC 1250", enabled: true },
  { id: "mythic_medal", label: "Mythic Medal", value: "1250", enabled: true },
  { id: "nations_pride", label: "Nation's Pride", value: "12", enabled: true },
  { id: "seasonal_champion", label: "Seasonal Champion", value: "5", enabled: true },
  { id: "mcl_champion", label: "MCL Champion", value: "3", enabled: true },
  { id: "extra_1", label: "Нэмэлт 1", value: "", enabled: false },
  { id: "extra_2", label: "Нэмэлт 2", value: "", enabled: false },
];

export const DEFAULT_STATS: StatField[] = [
  { id: "bp", label: "Battle Points", value: "1,250,000", enabled: true },
  { id: "diamond", label: "Diamonds", value: "3,400", enabled: true },
  { id: "ticket", label: "Tickets", value: "820", enabled: true },
  { id: "emblem", label: "Emblems", value: "MAX", enabled: true },
  { id: "hero", label: "Heroes", value: "126", enabled: true },
  { id: "wr", label: "Win Rate", value: "62.4%", enabled: false },
  { id: "match", label: "Matches", value: "9,120", enabled: false },
  { id: "starlight", label: "Starlight", value: "24 сар", enabled: false },
];

export function makeRow(slots: number, title: string): SkinRow {
  return {
    id: uid("row"),
    title,
    slots: Array.from({ length: slots }, () => ({ id: uid("slot"), imageId: null })),
  };
}

export function defaultState(): EditorState {
  return {
    templateId: DEFAULT_TEMPLATE_ID,
    info: DEFAULT_INFO.map((f) => ({ ...f })),
    stats: DEFAULT_STATS.map((f) => ({ ...f })),
    profileImageId: null,
    recallImageId: null,
    rows: [makeRow(7, "EPIC SKINS"), makeRow(12, "LEGEND SKINS"), makeRow(9, "COLLECTOR SKINS")],
    showEmptyPlaceholders: true,
    watermark: "@arhat.edit",
  };
}
