import { ButtonItem, ToggleField } from "@decky/ui";
import { toaster } from "@decky/api";
import { action, setSetting } from "../../api/backend";
import { ActionId, Dongle, DongleStatus, SettingId } from "../../api/types";
import { dongleTitle } from "../../utils/format";
import { reportFailure } from "../feedback";
import { Section } from "./Section";

export function PairingSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const pair = async () => {
    const res = await action(dongle.id, ActionId.Pair, 0);
    reportFailure(dongle, res, "Pairing");
    if (res.ok) {
      toaster.toast({ title: dongleTitle(dongle.name), body: "Looking for a Stadia controller blinking orange." });
    }
  };
  return (
    <Section title="Pairing">
      <ButtonItem
        layout="below"
        description="Pairs a Stadia controller that is blinking orange."
        onClick={pair}
      >
        Pair a controller now
      </ButtonItem>
      <ToggleField
        label="Auto-pair"
        description="Pair controllers blinking orange without asking."
        checked={st.auto_pair}
        onChange={async (on) => {
          reportFailure(dongle, await setSetting(dongle.id, SettingId.AutoPair, on ? 1 : 0), "Auto-pair");
        }}
      />
    </Section>
  );
}
