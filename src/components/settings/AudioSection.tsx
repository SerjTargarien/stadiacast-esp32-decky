import { PanelSectionRow, DropdownItem, ToggleField } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { MIC_GAINS } from "../../constants";
import { reportFailure } from "../feedback";

/** Only shown when the mode has USB audio (Stadia HID, XInput, DualShock 4 with 1 player). */
export function AudioSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const change = async (id: SettingId, value: number, what: string) => {
    reportFailure(dongle, await setSetting(dongle.id, id, value), what);
  };
  return (
    <>
      <PanelSectionRow>
        <ToggleField
          label="Mute microphone"
          description={st.headset ? "Headset plugged into the controller." : undefined}
          checked={st.mic_muted}
          onChange={(on) => change(SettingId.MicMuted, on ? 1 : 0, "Mute")}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem
          label="Microphone gain"
          rgOptions={MIC_GAINS.map((g) => ({ data: g.value, label: g.label }))}
          selectedOption={st.mic_gain}
          onChange={(o) => o.data !== st.mic_gain && change(SettingId.MicGain, o.data, "Microphone gain")}
        />
      </PanelSectionRow>
    </>
  );
}
