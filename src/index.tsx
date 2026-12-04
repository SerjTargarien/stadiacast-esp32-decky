import { staticClasses } from "@decky/ui";
import { addEventListener, definePlugin, removeEventListener, toaster } from "@decky/api";
import { FaGamepad } from "react-icons/fa";
import type { BatteryLowEvent, Dongle } from "./api/types";
import { loadDongles, setDongles } from "./hooks/useDongles";
import { loadPluginSettings } from "./hooks/usePluginSettings";
import { dongleTitle } from "./utils/format";
import { QuickAccessPanel } from "./views/QuickAccessPanel";

export default definePlugin(() => {
  const onChanged = addEventListener<[Dongle[]]>("dongles_changed", (list) => setDongles(list));
  const onBatteryLow = addEventListener<[BatteryLowEvent]>("battery_low", (e) => {
    toaster.toast({
      title: `Low battery: P${e.player}`,
      body: `${dongleTitle(e.dongle)}: ${e.battery}%`,
    });
  });
  loadDongles();
  loadPluginSettings();

  return {
    name: "Stadiacast Adapter",
    titleView: <div className={staticClasses.Title}>Stadiacast Adapter</div>,
    content: <QuickAccessPanel />,
    icon: <FaGamepad />,
    onDismount() {
      removeEventListener("dongles_changed", onChanged);
      removeEventListener("battery_low", onBatteryLow);
    },
  };
});
