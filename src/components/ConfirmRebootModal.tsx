import type { ReactNode } from "react";
import { confirm } from "./feedback";

/** Asks before a change that restarts the dongle. */
export function confirmReboot(title: string, detail: ReactNode, okText: string, onOK: () => void) {
  confirm(
    title,
    <>
      {detail}
      {detail ? " " : ""}
      The dongle restarts: its controllers disconnect for a few seconds and reconnect on their own.
    </>,
    okText,
    onOK,
  );
}
