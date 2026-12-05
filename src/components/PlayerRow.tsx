import { Field } from "@decky/ui";
import { action } from "../api/backend";
import { ActionId, Dongle, DongleStatus, Player } from "../api/types";
import { Battery } from "./Battery";
import { ModeIcon } from "./ModeIcon";
import { SignalBars } from "./SignalBars";
import { reportFailure } from "./feedback";

/** Player number and mode icon on the left; charge bar, percentage and signal on the right. */
export function PlayerRow({ dongle, st, player, low }: { dongle: Dongle; st: DongleStatus; player: Player; low: number }) {
  const identify = async () => {
    reportFailure(dongle, await action(dongle.id, ActionId.Identify, player.index), "Identify");
  };
  const dim = player.connected ? 1 : 0.6;
  return (
    <Field
      label={
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.6em", opacity: dim }}>
          <span style={{ width: "1em", textAlign: "center", fontWeight: "bold" }}>{player.index + 1}</span>
          <ModeIcon st={st} />
        </span>
      }
      childrenContainerWidth="max"
      inlineWrap="keep-inline"
      focusable
      onActivate={player.connected ? identify : undefined}
      onOKActionDescription={player.connected ? "Identify (rumble)" : undefined}
    >
      <span style={{ display: "flex", alignItems: "center", gap: "0.6em", width: "100%" }}>
        {player.connected ? (
          <>
            <Battery player={player} low={low} />
            <SignalBars dbm={player.signal} />
          </>
        ) : (
          <span style={{ flex: "1 1 auto", opacity: dim }}>Waiting</span>
        )}
      </span>
    </Field>
  );
}
