import { Field, PanelSection, PanelSectionRow } from "@decky/ui";
import { useQuickAccessVisible } from "@decky/api";
import { useEffect } from "react";
import { setPanelOpen } from "../api/backend";
import { DongleSection } from "../components/DongleSection";
import { PluginSettings } from "../components/PluginSettings";
import { useDongles } from "../hooks/useDongles";
import { lowBatteryThreshold, usePluginSettings } from "../hooks/usePluginSettings";

export function QuickAccessPanel() {
  const dongles = useDongles();
  const low = lowBatteryThreshold(usePluginSettings());
  const visible = useQuickAccessVisible();

  // Poll faster while the panel is on screen.
  useEffect(() => {
    setPanelOpen(visible);
  }, [visible]);
  useEffect(() => () => void setPanelOpen(false), []);

  return (
    <>
      {dongles === null && (
        <PanelSection>
          <PanelSectionRow>
            <Field label="Looking for dongles…" focusable />
          </PanelSectionRow>
        </PanelSection>
      )}
      {dongles?.length === 0 && (
        <PanelSection>
          <PanelSectionRow>
            <Field
              label="No dongles found"
              description="Plug a Stadiacast-ESP32 dongle into this device over USB."
              focusable
            />
          </PanelSectionRow>
        </PanelSection>
      )}
      {dongles?.map((d) => <DongleSection key={d.id} dongle={d} low={low} />)}
      <PluginSettings />
    </>
  );
}
