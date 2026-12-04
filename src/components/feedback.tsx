import { ConfirmModal, showModal } from "@decky/ui";
import { toaster } from "@decky/api";
import type { ReactNode } from "react";
import type { ActionResult, Dongle } from "../api/types";
import { dongleTitle } from "../utils/format";

const REASONS: Record<string, string> = {
  not_ready: "The dongle isn't ready: it may be restarting or unplugged.",
  invalid: "The plugin sent a value the firmware doesn't accept.",
  refused: "The dongle refused the request.",
};

/** Toast when a SET or ACTION didn't go through. */
export function reportFailure(dongle: Dongle, result: ActionResult, what: string) {
  if (result.ok) return;
  toaster.toast({
    title: `${dongleTitle(dongle.name)}: ${what} failed`,
    body: REASONS[result.error ?? "refused"] ?? REASONS.refused,
  });
}

export function confirm(title: string, description: ReactNode, okText: string, onOK: () => void) {
  showModal(
    <ConfirmModal strTitle={title} strDescription={description} strOKButtonText={okText} onOK={onOK} />,
  );
}
