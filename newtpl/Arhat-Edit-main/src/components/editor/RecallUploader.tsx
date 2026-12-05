"use client";

import SlotUploader from "./SlotUploader";

export default function RecallUploader(props: {
  imageId: string | null;
  onPick: (id: string) => void;
  onRemove: () => void;
}) {
  return <SlotUploader kind="RECALL" aspect="3 / 4" {...props} />;
}
