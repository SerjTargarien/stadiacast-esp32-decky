import { Field } from "@decky/ui";
import { action } from "../api/backend";
import { ActionId, Dongle, Player } from "../api/types";
import { BatteryIcon } from "./BatteryIcon";
import { SignalBars } from "./SignalBars";
import { reportFailure } from "./feedback";

export function PlayerRow({ dongle, player, low }: { dongle: Dongle; player: Player; low: number }) {
  const identify = async () => {
    reportFailure(dongle, await action(dongle.id, ActionId.Identify, player.index), "Identify");
  };
  return (
    <Field
      label={`P${player.index + 1}`}
      focusable
      padding="compact"
      onActivate={player.connected ? identify : undefined}
      onOKActionDescription={player.connected ? "Identify (rumble)" : undefined}
    >
      {player.connected ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: "1em" }}>
          <BatteryIcon player={player} low={low} />
          <SignalBars dbm={player.signal} />
        </span>
      ) : (
        <span style={{ opacity: 0.6 }}>Waiting</span>
      )}
    </Field>
  );
}
