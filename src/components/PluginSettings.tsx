import { ButtonItem, DropdownItem, PanelSection, PanelSectionRow, TextField, ToggleField } from "@decky/ui";
import { useEffect, useState } from "react";
import { LOW_BATTERY_THRESHOLDS } from "../constants";
import { updatePluginSettings, usePluginSettings } from "../hooks/usePluginSettings";
import { Collapsible } from "./Collapsible";

export function PluginSettings() {
  const settings = usePluginSettings();
  const [repo, setRepo] = useState(settings?.release_repo ?? "");
  useEffect(() => setRepo(settings?.release_repo ?? ""), [settings?.release_repo]);
  if (!settings) return null;

  return (
    <PanelSection>
      <Collapsible id="plugin" title="Plugin settings">
        <PanelSectionRow>
          <ToggleField
            label="Low-battery notifications"
            checked={settings.notifications}
            onChange={(on) => updatePluginSettings({ notifications: on })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label="Low battery below"
            rgOptions={LOW_BATTERY_THRESHOLDS.map((t) => ({ data: t, label: `${t}%` }))}
            selectedOption={settings.low_battery_threshold}
            onChange={(o) => updatePluginSettings({ low_battery_threshold: o.data })}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <TextField
            label="Firmware releases from"
            description="GitHub repository (owner/name) whose latest release is the newest firmware."
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
          />
        </PanelSectionRow>
        {repo.trim() !== settings.release_repo && (
          <PanelSectionRow>
            <ButtonItem layout="below" onClick={() => updatePluginSettings({ release_repo: repo })}>
              Save repository
            </ButtonItem>
          </PanelSectionRow>
        )}
        <PanelSectionRow>
          <ToggleField
            label="Fake dongles"
            description="Simulated dongles, to try the plugin without hardware."
            checked={settings.mock}
            onChange={(on) => updatePluginSettings({ mock: on })}
          />
        </PanelSectionRow>
      </Collapsible>
    </PanelSection>
  );
}
