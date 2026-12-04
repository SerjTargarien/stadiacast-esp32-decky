import { DialogHeader, Field, useParams } from "@decky/ui";
import { useEffect } from "react";
import { setPageOpen } from "../api/backend";
import { AboutSection } from "../components/settings/AboutSection";
import { AudioSection } from "../components/settings/AudioSection";
import { InputSection } from "../components/settings/InputSection";
import { ModeSection } from "../components/settings/ModeSection";
import { PairingSection } from "../components/settings/PairingSection";
import { useDongle } from "../hooks/useDongles";
import { dongleTitle, modeName } from "../utils/format";
import { Page } from "./Page";

export function DongleDetailPage() {
  const { dongleId } = useParams<{ dongleId: string }>();
  const id = decodeURIComponent(dongleId);
  const dongle = useDongle(id);

  useEffect(() => {
    setPageOpen(id, true);
    return () => {
      setPageOpen(id, false);
    };
  }, [id]);

  if (dongle === undefined) return <Page>{null}</Page>;
  if (dongle === null) {
    return (
      <Page>
        <DialogHeader>Dongle not connected</DialogHeader>
        <Field label="This dongle is no longer plugged in." focusable />
      </Page>
    );
  }

  const st = dongle.status;
  const waiting =
    dongle.state === "restarting"
      ? "Restarting… its controllers reconnect on their own."
      : dongle.state === "updating"
        ? "Updating the firmware… its controllers reconnect when it's done."
        : null;

  return (
    <Page>
      <DialogHeader>
        {dongleTitle(dongle.name)}
        {st ? ` · ${modeName(st.mode)} · ${st.players}P` : ""}
      </DialogHeader>
      {waiting && <Field label={waiting} focusable />}
      {dongle.state === "ok" && st && (
        <>
          <ModeSection dongle={dongle} st={st} />
          {dongle.has_audio && <AudioSection dongle={dongle} st={st} />}
          <InputSection dongle={dongle} st={st} />
          <PairingSection dongle={dongle} st={st} />
          <AboutSection dongle={dongle} st={st} />
        </>
      )}
    </Page>
  );
}
