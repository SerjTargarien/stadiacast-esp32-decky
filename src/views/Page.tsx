import { DialogBody } from "@decky/ui";
import type { ReactNode } from "react";

/** Full-screen route page below Steam's header, as Decky's own pages do it. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <div style={{ marginTop: "40px", height: "calc(100% - 40px)", overflowY: "auto" }}>
      <DialogBody>{children}</DialogBody>
    </div>
  );
}
