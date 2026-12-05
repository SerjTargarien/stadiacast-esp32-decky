// Temporary: logs Steam's controller list next to the dongles' players, to find out
// whether each dongle player can be matched to the number Steam gives it.
import { callable } from "@decky/api";
import type { Dongle } from "../api/types";

const logDebug = callable<[text: string], void>("log_debug");

const hex = (n: number) => (n >>> 0).toString(16).padStart(4, "0");
let lastSteam = "";
let lastDongles = "";

function send(text: string) {
  logDebug(text).catch((e) => console.error("[Stadiacast Adapter] log_debug failed", e));
}

/** Logs the list each time Steam reports a change. Returns the unregister function. */
export function startControllerLog(): () => void {
  try {
    const reg = SteamClient.Input.RegisterForControllerListChanges((list) => {
      const text = [
        `Steam controller list (${list.length}):`,
        ...list.map(
          (c, pos) =>
            `  pos=${pos} index=${c.nControllerIndex} xinput=${c.nXInputIndex} type=${c.eControllerType}` +
            ` usb=${hex(c.unVendorID)}:${hex(c.unProductID)} unique=${c.unUniqueID} wireless=${c.bWireless}` +
            ` remote=${c.bRemoteDevice} serial="${c.strSerialNumber}" name="${c.strName}"`,
        ),
      ].join("\n");
      if (text === lastSteam) return;
      lastSteam = text;
      send(text);
    });
    send("Steam controller log started");
    return () => reg?.unregister();
  } catch (e) {
    send(`Steam controller list not available: ${e}`);
    return () => {};
  }
}

/** Logs which dongle players are connected, when that changes. */
export function logDongles(list: Dongle[]) {
  const text = [
    "Dongle players:",
    ...list.map(
      (d) =>
        `  ${d.name} (${d.id}) ${d.state} mode=${d.status?.mode} players=${d.status?.players}: ` +
        d.players.map((p) => `P${p.index + 1}=${p.connected ? "on" : "off"}`).join(" "),
    ),
  ].join("\n");
  if (text === lastDongles) return;
  lastDongles = text;
  send(text);
}
