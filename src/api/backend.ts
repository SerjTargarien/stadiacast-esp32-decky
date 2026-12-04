import { callable } from "@decky/api";
import type { ActionId, ActionResult, Dongle, PluginSettings, SetResult, SettingId } from "./types";

export const listDongles = callable<[], Dongle[]>("list_dongles");
export const setSetting = callable<[dongleId: string, settingId: SettingId, value: number], SetResult>("set_setting");
export const action = callable<[dongleId: string, actionId: ActionId, arg: number], ActionResult>("action");
export const setPageOpen = callable<[dongleId: string, open: boolean], void>("set_page_open");
export const getPluginSettings = callable<[], PluginSettings>("get_plugin_settings");
export const setPluginSettings = callable<[patch: Partial<PluginSettings>], PluginSettings>("set_plugin_settings");
