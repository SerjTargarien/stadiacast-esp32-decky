import { PanelSectionRow, ButtonItem, ToggleField } from "@decky/ui";
import { toaster } from "@decky/api";
import { action, setSetting } from "../../api/backend";
import { ActionId, Dongle, DongleStatus, SettingId } from "../../api/types";
import { dongleTitle } from "../../utils/format";
import { reportFailure } from "../feedback";

export function PairingSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const pair = async () => {
    const res = await action(dongle.id, ActionId.Pair, 0);
    reportFailure(dongle, res, "Pairing");
    if (res.ok) {
      toaster.toast({ title: dongleTitle(dongle.name), body: "Looking for a Stadia controller blinking orange." });
    }
  };
  return (
    <>
      <PanelSectionRow>
        <ToggleField
          label="Auto-pair"
          description="Pairs controllers blinking orange on its own."
          checked={st.auto_pair}
          onChange={async (on) => {
            reportFailure(dongle, await setSetting(dongle.id, SettingId.AutoPair, on ? 1 : 0), "Auto-pair");
          }}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={pair}>
          Pair a controller now
        </ButtonItem>
      </PanelSectionRow>
    </>
  );
}
