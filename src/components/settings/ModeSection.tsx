import { DropdownItem } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { MODES, PLAYER_COUNTS, SINGLE_PLAYER_MODES, XINPUT } from "../../constants";
import { modeName } from "../../utils/format";
import { confirmReboot } from "../ConfirmRebootModal";
import { reportFailure } from "../feedback";
import { Section } from "./Section";

const XINPUT_NOTE = "DualShock 4, Switch Pro and PS3 have one player: with more players the dongle runs as XInput.";

export function ModeSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const change = async (id: SettingId, value: number, what: string) => {
    reportFailure(dongle, await setSetting(dongle.id, id, value), what);
  };

  const pickMode = (mode: number) => {
    if (mode === st.mode) return;
    const fallback = st.players > 1 && SINGLE_PLAYER_MODES.includes(mode);
    confirmReboot(
      `Switch to ${modeName(mode)}?`,
      fallback ? `With ${st.players} players it runs as XInput until you go back to 1 player.` : "",
      "Switch and restart",
      () => change(SettingId.Mode, mode, "USB mode"),
    );
  };

  const pickPlayers = (players: number) => {
    if (players === st.players) return;
    confirmReboot(
      `${players} ${players === 1 ? "player" : "players"}?`,
      players > 1 && st.mode !== XINPUT && st.mode !== 0 ? "With more than 1 player this mode runs as XInput." : "",
      "Change and restart",
      () => change(SettingId.Players, players, "Players"),
    );
  };

  return (
    <Section title="USB">
      <DropdownItem
        label="USB mode"
        description={`The controller type the host sees. ${XINPUT_NOTE}`}
        rgOptions={MODES.map((m) => ({ data: m.value, label: m.label }))}
        selectedOption={st.mode}
        onChange={(o) => pickMode(o.data)}
      />
      <DropdownItem
        label="Players"
        description="How many controllers this dongle takes. More than 1 has no USB audio."
        rgOptions={PLAYER_COUNTS.map((n) => ({ data: n, label: String(n) }))}
        selectedOption={st.players}
        onChange={(o) => pickPlayers(o.data)}
      />
    </Section>
  );
}
