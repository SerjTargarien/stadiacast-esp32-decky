import { PanelSectionRow, Field } from "@decky/ui";
import { WEB_PANEL } from "../constants";

export function NeedsFirmware() {
  return (
    <PanelSectionRow>
      <Field
        label="Firmware too old"
        description={`Update the dongle to v1.8.10-serj.5 or later: join its Wi-Fi from a phone, open ${WEB_PANEL} and use Browser Firmware Update (OTA).`}
        focusable
      />
    </PanelSectionRow>
  );
}
