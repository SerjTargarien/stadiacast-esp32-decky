import { DropdownItem } from "@decky/ui";
import { setSetting } from "../../api/backend";
import { Dongle, DongleStatus, SettingId } from "../../api/types";
import { DEADZONES } from "../../constants";
import { reportFailure } from "../feedback";
import { Section } from "./Section";

export function InputSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  return (
    <Section title="Input">
      <DropdownItem
        label="Stick deadzone"
        description="Ignores small stick movements, e.g. drift."
        rgOptions={DEADZONES.map((d) => ({ data: d.value, label: d.label }))}
        selectedOption={st.deadzone}
        onChange={async (o) => {
          if (o.data === st.deadzone) return;
          reportFailure(dongle, await setSetting(dongle.id, SettingId.Deadzone, o.data), "Stick deadzone");
        }}
      />
    </Section>
  );
}
