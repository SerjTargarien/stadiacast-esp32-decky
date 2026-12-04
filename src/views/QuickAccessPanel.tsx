import { ButtonItem, Field, Navigation, PanelSection, PanelSectionRow } from "@decky/ui";
import { DongleSection } from "../components/DongleSection";
import { ROUTE_SETTINGS } from "../constants";
import { useDongles } from "../hooks/useDongles";
import { lowBatteryThreshold, usePluginSettings } from "../hooks/usePluginSettings";

export function QuickAccessPanel() {
  const dongles = useDongles();
  const settings = usePluginSettings();
  const low = lowBatteryThreshold(settings);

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
      <PanelSection>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() => {
              Navigation.Navigate(ROUTE_SETTINGS);
              Navigation.CloseSideMenus();
            }}
          >
            Plugin settings
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
}
