import { ButtonItem, DialogHeader, DropdownItem, TextField, ToggleField } from "@decky/ui";
import { useEffect, useState } from "react";
import { Section } from "../components/settings/Section";
import { LOW_BATTERY_THRESHOLDS } from "../constants";
import { updatePluginSettings, usePluginSettings } from "../hooks/usePluginSettings";
import { Page } from "./Page";

export function PluginSettingsPage() {
  const settings = usePluginSettings();
  const [repo, setRepo] = useState(settings?.release_repo ?? "");
  useEffect(() => setRepo(settings?.release_repo ?? ""), [settings?.release_repo]);

  if (!settings) return <Page>{null}</Page>;
  return (
    <Page>
      <DialogHeader>Stadiacast Adapter</DialogHeader>
      <Section title="Battery">
        <ToggleField
          label="Low-battery notifications"
          checked={settings.notifications}
          onChange={(on) => updatePluginSettings({ notifications: on })}
        />
        <DropdownItem
          label="Low battery below"
          description="Notifies once when a controller drops below this, and marks it red."
          rgOptions={LOW_BATTERY_THRESHOLDS.map((t) => ({ data: t, label: `${t}%` }))}
          selectedOption={settings.low_battery_threshold}
          onChange={(o) => updatePluginSettings({ low_battery_threshold: o.data })}
        />
      </Section>
      <Section title="Firmware updates">
        <TextField
          label="Release repository"
          description="GitHub repository whose latest release counts as the newest firmware (owner/name)."
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
        />
        <ButtonItem
          layout="below"
          disabled={repo.trim() === settings.release_repo}
          onClick={() => updatePluginSettings({ release_repo: repo })}
        >
          Save repository
        </ButtonItem>
      </Section>
      <Section title="Development">
        <ToggleField
          label="Fake dongles"
          description="Shows simulated dongles instead of real ones, to try the plugin without hardware."
          checked={settings.mock}
          onChange={(on) => updatePluginSettings({ mock: on })}
        />
      </Section>
    </Page>
  );
}
