import { ButtonItem, Field } from "@decky/ui";
import { action } from "../../api/backend";
import { ActionId, Dongle, DongleStatus } from "../../api/types";
import { WEB_PANEL } from "../../constants";
import { confirmReboot } from "../ConfirmRebootModal";
import { confirm, reportFailure } from "../feedback";
import { Section } from "./Section";

function lastUpdateText(dongle: Dongle) {
  const u = dongle.last_update;
  if (!u) return null;
  if (u.result === "updated") return `Updated from ${u.from} to ${u.to}.`;
  return `Nothing was installed: still ${u.to}. The web panel's Home Wi-Fi / LAN Auto-OTA section shows why.`;
}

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
  // Unknown latest version (offline): offer the update anyway, Auto-OTA decides.
  const canUpdate = dongle.update_available || dongle.latest_version === null;

  return (
    <Section title="Dongle">
      <Field
        label="Firmware"
        description={
          dongle.update_available
            ? `Version ${dongle.latest_version} is available.`
            : dongle.latest_version
              ? "Up to date."
              : undefined
        }
        focusable
      >
        {dongle.version}
      </Field>
      {result && <Field label={result} focusable />}
      {st.home_wifi && canUpdate && (
        <ButtonItem layout="below" onClick={update}>
          {dongle.update_available ? `Update to ${dongle.latest_version}` : "Update via Auto-OTA"}
        </ButtonItem>
      )}
      {!st.home_wifi && dongle.update_available && (
        <Field
          label="Update from here"
          description={`Save your home Wi-Fi in the web panel first: join the dongle's Wi-Fi from a phone, open ${WEB_PANEL}, Home Wi-Fi / LAN Auto-OTA.`}
          focusable
        />
      )}
      <Field label="Wi-Fi channel" focusable>
        {st.channel}
      </Field>
      <Field label="Dongle ID" focusable>
        {dongle.id.match(/../g)?.join(":")}
      </Field>
      <ButtonItem layout="below" onClick={reboot}>
        Restart dongle
      </ButtonItem>
    </Section>
  );
}
