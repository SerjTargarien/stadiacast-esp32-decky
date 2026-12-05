import { PanelSectionRow, ButtonItem, Field } from "@decky/ui";
import { action } from "../../api/backend";
import { ActionId, Dongle, DongleStatus } from "../../api/types";
import { confirmReboot } from "../ConfirmRebootModal";
import { confirm, reportFailure } from "../feedback";

function lastUpdateText(dongle: Dongle) {
  const u = dongle.last_update;
  if (!u) return null;
  if (u.result === "updated") return `Updated from ${u.from} to ${u.to}.`;
  return `Nothing was installed. The web panel's Home Wi-Fi / LAN Auto-OTA section shows why.`;
}

/** Firmware version, update result and update as one group; Wi-Fi channel; restart. */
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
  // Needs home Wi-Fi saved in the web panel. Latest version unknown (offline): offer it anyway, Auto-OTA decides.
  const canUpdate = st.home_wifi && (dongle.update_available || dongle.latest_version === null);

  return (
    <>
      <PanelSectionRow>
        <Field label="Firmware" focusable bottomSeparator={result || canUpdate ? "none" : "standard"}>
          {dongle.version}
        </Field>
      </PanelSectionRow>
      {result && (
        <PanelSectionRow>
          <Field description={result} focusable bottomSeparator={canUpdate ? "none" : "standard"} />
        </PanelSectionRow>
      )}
      {canUpdate && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={update}>
            {dongle.update_available ? `Update to ${dongle.latest_version}` : "Update via Auto-OTA"}
          </ButtonItem>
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
