"use client";

import SlotUploader from "./SlotUploader";

export default function ProfileUploader(props: {
  imageId: string | null;
  onPick: (id: string) => void;
  onRemove: () => void;
}) {
  return <SlotUploader kind="PROFILE" aspect="3 / 4" {...props} />;
}
