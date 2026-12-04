import { DialogControlsSection, DialogControlsSectionHeader } from "@decky/ui";
import type { ReactNode } from "react";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DialogControlsSection>
      <DialogControlsSectionHeader>{title}</DialogControlsSectionHeader>
      {children}
    </DialogControlsSection>
  );
}
