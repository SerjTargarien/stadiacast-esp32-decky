import { ButtonItem, Field, Navigation, PanelSection, PanelSectionRow } from "@decky/ui";
import type { Dongle } from "../api/types";
import { dongleRoute } from "../constants";
import { dongleTitle, modeName } from "../utils/format";
import { NeedsFirmware } from "./NeedsFirmware";
import { PlayerRow } from "./PlayerRow";

function openPage(id: string) {
  Navigation.Navigate(dongleRoute(id));
  Navigation.CloseSideMenus();
}

export function DongleSection({ dongle, low }: { dongle: Dongle; low: number }) {
  const st = dongle.status;
  return (
    <PanelSection title={dongleTitle(dongle.name)}>
      {dongle.state === "needs_firmware" && <NeedsFirmware />}
      {dongle.state === "restarting" && (
        <PanelSectionRow>
          <Field label="Restarting…" focusable />
        </PanelSectionRow>
      )}
      {dongle.state === "updating" && (
        <PanelSectionRow>
          <Field label="Updating firmware…" description="Its controllers reconnect when it's done." focusable />
        </PanelSectionRow>
      )}
      {dongle.state === "ok" && st && (
        <>
          {dongle.players.map((p) => (
            <PanelSectionRow key={p.index}>
              <PlayerRow dongle={dongle} player={p} low={low} />
            </PanelSectionRow>
          ))}
          <PanelSectionRow>
            <ButtonItem
              layout="below"
              description={dongle.update_available ? `Firmware ${dongle.latest_version} available` : undefined}
              onClick={() => openPage(dongle.id)}
            >
              {`${modeName(st.mode)} · ${st.players}P · Settings`}
            </ButtonItem>
          </PanelSectionRow>
        </>
      )}
    </PanelSection>
  );
}
