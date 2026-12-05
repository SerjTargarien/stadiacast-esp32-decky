import { staticClasses } from "@decky/ui";
import { addEventListener, definePlugin, removeEventListener, toaster } from "@decky/api";
import { FaGamepad } from "react-icons/fa";
import type { BatteryLowEvent, Dongle } from "./api/types";
import { logDongles, startControllerLog } from "./debug/controllerLog";
import { loadDongles, setDongles } from "./hooks/useDongles";
import { loadPluginSettings } from "./hooks/usePluginSettings";
import { QuickAccessPanel } from "./views/QuickAccessPanel";

export default definePlugin(() => {
  const onChanged = addEventListener<[Dongle[]]>("dongles_changed", (list) => {
    setDongles(list);
    logDongles(list);
  });
  const stopControllerLog = startControllerLog();
  const onBatteryLow = addEventListener<[BatteryLowEvent]>("battery_low", (e) => {
    toaster.toast({
      title: `Low battery: P${e.player}`,
      body: `${e.dongle}: ${e.battery}%`,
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
      stopControllerLog();
      removeEventListener("dongles_changed", onChanged);
      removeEventListener("battery_low", onBatteryLow);
    },
  };
});
