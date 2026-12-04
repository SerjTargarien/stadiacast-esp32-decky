import { useEffect, useState } from "react";
import { getPluginSettings, setPluginSettings } from "../api/backend";
import type { PluginSettings } from "../api/types";

let current: PluginSettings | null = null;
const subscribers = new Set<(s: PluginSettings | null) => void>();

function publish(s: PluginSettings) {
  current = s;
  subscribers.forEach((fn) => fn(current));
}

export async function loadPluginSettings() {
  try {
    publish(await getPluginSettings());
  } catch (e) {
    console.error("[Stadiacast Adapter] get_plugin_settings failed", e);
  }
}

/** Saves a change; the backend returns the settings as stored. */
export async function updatePluginSettings(patch: Partial<PluginSettings>) {
  publish(await setPluginSettings(patch));
}

export function usePluginSettings(): PluginSettings | null {
  const [settings, setState] = useState(current);
  useEffect(() => {
    subscribers.add(setState);
    setState(current);
    return () => {
      subscribers.delete(setState);
    };
  }, []);
  return settings;
}

export const lowBatteryThreshold = (s: PluginSettings | null) => s?.low_battery_threshold ?? 20;
