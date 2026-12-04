import { Field, PanelSection, PanelSectionRow } from "@decky/ui";
import type { Dongle } from "../api/types";
import { dongleTitle, modeName } from "../utils/format";
import { Collapsible } from "./Collapsible";
import { NeedsFirmware } from "./NeedsFirmware";
import { PlayerRow } from "./PlayerRow";
import { AboutSection } from "./settings/AboutSection";
import { AudioSection } from "./settings/AudioSection";
import { InputSection } from "./settings/InputSection";
import { ModeSection } from "./settings/ModeSection";
import { PairingSection } from "./settings/PairingSection";

export function DongleSection({ dongle, low }: { dongle: Dongle; low: number }) {
  const st = dongle.status;
  return (
    <PanelSection title={dongleTitle(dongle.name)}>
      {dongle.state === "needs_firmware" && <NeedsFirmware />}
      {dongle.state === "restarting" && (
        <PanelSectionRow>
          <Field label="Restarting…" description="Its controllers reconnect on their own." focusable />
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
          <Collapsible
            id={`${dongle.id}/settings`}
            title="Settings"
            description={`${modeName(st.mode)} · ${st.players} ${st.players === 1 ? "player" : "players"}`}
          >
            <ModeSection dongle={dongle} st={st} />
            {dongle.has_audio && <AudioSection dongle={dongle} st={st} />}
            <InputSection dongle={dongle} st={st} />
            <PairingSection dongle={dongle} st={st} />
          </Collapsible>
          <Collapsible
            id={`${dongle.id}/firmware`}
            title="Firmware"
            description={
              dongle.update_available ? `${dongle.version} · ${dongle.latest_version} available` : (dongle.version ?? "")
            }
          >
            <AboutSection dongle={dongle} st={st} />
          </Collapsible>
        </>
      )}
    </PanelSection>
  );
}
