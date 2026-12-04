import { PanelSectionRow, DropdownItem } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { DEADZONES } from "../../constants";
import { reportFailure } from "../feedback";

export function InputSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  return (
    <PanelSectionRow>
      <DropdownItem
        label="Stick deadzone"
        rgOptions={DEADZONES.map((d) => ({ data: d.value, label: d.label }))}
        selectedOption={st.deadzone}
        onChange={async (o) => {
          if (o.data === st.deadzone) return;
          reportFailure(dongle, await setSetting(dongle.id, SettingId.Deadzone, o.data), "Stick deadzone");
        }}
      />
    </PanelSectionRow>
  );
}
