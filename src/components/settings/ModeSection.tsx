import { PanelSectionRow, DropdownItem } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { MODES, PLAYER_COUNTS, SINGLE_PLAYER_MODES, XINPUT } from "../../constants";
import { modeName } from "../../utils/format";
import { confirmReboot } from "../ConfirmRebootModal";
import { reportFailure } from "../feedback";

export function ModeSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const change = async (id: SettingId, value: number, what: string) => {
    reportFailure(dongle, await setSetting(dongle.id, id, value), what);
  };

  const pickMode = (mode: number) => {
    if (mode === st.mode) return;
    const fallback = st.players > 1 && SINGLE_PLAYER_MODES.includes(mode);
    confirmReboot(
      `Switch to ${modeName(mode)}?`,
      fallback ? `It has one player: with ${st.players} players the dongle runs as XInput until you go back to 1.` : "",
      "Switch and restart",
      () => change(SettingId.Mode, mode, "USB mode"),
    );
  };

  const pickPlayers = (players: number) => {
    if (players === st.players) return;
    confirmReboot(
      `${players} ${players === 1 ? "player" : "players"}?`,
      players > 1 && st.mode !== XINPUT && st.mode !== 0
        ? `${modeName(st.mode)} has one player: with more the dongle runs as XInput.`
        : players > 1 && st.players === 1
          ? "With more than 1 player there is no USB audio."
          : "",
      "Change and restart",
      () => change(SettingId.Players, players, "Players"),
    );
  };

  return (
    <>
      <PanelSectionRow>
        <DropdownItem
          label="USB mode"
          rgOptions={MODES.map((m) => ({ data: m.value, label: m.label }))}
          selectedOption={st.mode}
          onChange={(o) => pickMode(o.data)}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem
          label="Players"
          rgOptions={PLAYER_COUNTS.map((n) => ({ data: n, label: String(n) }))}
          selectedOption={st.players}
          onChange={(o) => pickPlayers(o.data)}
        />
      </PanelSectionRow>
    </>
  );
}
