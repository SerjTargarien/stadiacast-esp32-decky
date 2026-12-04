import { DropdownItem, ToggleField } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { MIC_GAINS } from "../../constants";
import { reportFailure } from "../feedback";
import { Section } from "./Section";

/** Only shown when the mode has USB audio (Stadia HID, XInput, DualShock 4 with 1 player). */
export function AudioSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const change = async (id: SettingId, value: number, what: string) => {
    reportFailure(dongle, await setSetting(dongle.id, id, value), what);
  };
  return (
    <Section title="Microphone">
      <ToggleField
        label="Mute microphone"
        description={`Also toggled by the controller's mic-mute hotkey; unmuted after a restart.${st.headset ? " Headset plugged into controller 1." : ""}`}
        checked={st.mic_muted}
        onChange={(on) => change(SettingId.MicMuted, on ? 1 : 0, "Mute")}
      />
      <DropdownItem
        label="Microphone gain"
        rgOptions={MIC_GAINS.map((g) => ({ data: g.value, label: g.label }))}
        selectedOption={st.mic_gain}
        onChange={(o) => o.data !== st.mic_gain && change(SettingId.MicGain, o.data, "Microphone gain")}
      />
    </Section>
  );
}
