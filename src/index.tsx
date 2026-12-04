import { PanelSection, PanelSectionRow, Field, staticClasses } from "@decky/ui";
import { callable, definePlugin } from "@decky/api";
import { useEffect, useState } from "react";
import { FaGamepad } from "react-icons/fa";

type BackendInfo = { root: boolean; python: string; decky: string };

const backendInfo = callable<[], BackendInfo>("backend_info");

function QuickAccessPanel() {
  const [info, setInfo] = useState<BackendInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    backendInfo().then(setInfo, (e) => setError(String(e)));
  }, []);

  return (
    <PanelSection title="Backend">
      <PanelSectionRow>
        <Field label="Status" focusable>
          {error ?? (info ? (info.root ? "Running as root" : "Not running as root") : "Starting…")}
        </Field>
      </PanelSectionRow>
      {info && (
        <PanelSectionRow>
          <Field label="Python / Decky" focusable>
            {info.python} / {info.decky}
          </Field>
        </PanelSectionRow>
      )}
    </PanelSection>
  );
}

export default definePlugin(() => ({
  name: "Stadiacast Adapter",
  titleView: <div className={staticClasses.Title}>Stadiacast Adapter</div>,
  content: <QuickAccessPanel />,
  icon: <FaGamepad />,
}));
