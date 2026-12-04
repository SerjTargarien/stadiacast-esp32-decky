import { PanelSectionRow, ButtonItem, Field } from "@decky/ui";
import { action } from "../../api/backend";
import { ActionId, Dongle, DongleStatus } from "../../api/types";
import { WEB_PANEL } from "../../constants";
import { confirmReboot } from "../ConfirmRebootModal";
import { confirm, reportFailure } from "../feedback";

function lastUpdateText(dongle: Dongle) {
  const u = dongle.last_update;
  if (!u) return null;
  if (u.result === "updated") return `Updated from ${u.from} to ${u.to}.`;
  return `Nothing was installed. The web panel's Home Wi-Fi / LAN Auto-OTA section shows why.`;
}

/** Firmware version and update, Wi-Fi channel, restart. */
export function AboutSection({ dongle, st }: { dongle: Dongle; st: DongleStatus }) {
  const update = () =>
    confirm(
      "Update the firmware?",
      "The dongle joins your home Wi-Fi and installs the latest release. Its controllers disconnect until it restarts with the new version.",
      "Update",
      async () => reportFailure(dongle, await action(dongle.id, ActionId.Update, 0), "Update"),
    );
  const reboot = () =>
    confirmReboot("Restart the dongle?", "", "Restart", async () =>
      reportFailure(dongle, await action(dongle.id, ActionId.Reboot, 0), "Restart"),
    );

  const result = lastUpdateText(dongle);
  // Latest version unknown (offline): offer the update anyway, Auto-OTA decides.
  const canUpdate = dongle.update_available || dongle.latest_version === null;

  return (
    <>
      {result && (
        <PanelSectionRow>
          <Field description={result} focusable />
        </PanelSectionRow>
      )}
      {st.home_wifi && canUpdate && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={update}>
            {dongle.update_available ? `Update to ${dongle.latest_version}` : "Update via Auto-OTA"}
          </ButtonItem>
        </PanelSectionRow>
      )}
      {!st.home_wifi && dongle.update_available && (
        <PanelSectionRow>
          <Field
            description={`To update from here, save your home Wi-Fi in the web panel: join the dongle's Wi-Fi from a phone and open ${WEB_PANEL}.`}
            focusable
          />
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <Field label="Wi-Fi channel" focusable>
          {st.channel}
        </Field>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={reboot}>
          Restart dongle
        </ButtonItem>
      </PanelSectionRow>
    </>
  );
}
