import { staticClasses } from "@decky/ui";
import { addEventListener, definePlugin, removeEventListener, routerHook, toaster } from "@decky/api";
import { FaGamepad } from "react-icons/fa";
import type { BatteryLowEvent, Dongle } from "./api/types";
import { ROUTE_DONGLE, ROUTE_SETTINGS } from "./constants";
import { loadDongles, setDongles } from "./hooks/useDongles";
import { loadPluginSettings } from "./hooks/usePluginSettings";
import { dongleTitle } from "./utils/format";
import { DongleDetailPage } from "./views/DongleDetailPage";
import { PluginSettingsPage } from "./views/PluginSettingsPage";
import { QuickAccessPanel } from "./views/QuickAccessPanel";

export default definePlugin(() => {
  routerHook.addRoute(ROUTE_DONGLE, DongleDetailPage, { exact: true });
  routerHook.addRoute(ROUTE_SETTINGS, PluginSettingsPage, { exact: true });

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
      routerHook.removeRoute(ROUTE_DONGLE);
      routerHook.removeRoute(ROUTE_SETTINGS);
    },
  };
});
