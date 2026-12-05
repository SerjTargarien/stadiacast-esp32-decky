// Shapes returned by the backend (main.py, py_modules/stadiacast_adapter/dongles.py).

export type DongleState = "ok" | "restarting" | "updating" | "needs_firmware";

export enum ChargeState {
  Unknown = 0,
  Battery = 1,
  Charging = 2,
  Full = 3,
}

export interface Player {
  index: number; // 0-based
  connected: boolean;
  battery: number; // %, -1 unknown
  signal: number; // dBm, -127 unknown
  charge: ChargeState;
}

export interface DongleStatus {
  mode: number;
  players: number;
  mic_muted: boolean;
  auto_pair: boolean;
  headset: boolean;
  home_wifi: boolean;
  mic_gain: number; // q8
  deadzone: number;
  tx_power: number; // quarter-dBm
  channel: number;
}

export interface LastUpdate {
  result: "updated" | "not_installed";
  from: string;
  to: string;
}

export interface Dongle {
  id: string;
  // Title to show: the dongle's Wi-Fi name; "STADIA_ESP32 · A1B2C3" when another dongle has
  // the same name; "Dongle A1B2C3" without one (firmware before serj.6). id stays the key.
  name: string;
  state: DongleState;
  version: string | null;
  serial: string | null; // only for needs_firmware
  status: DongleStatus | null; // only while ok
  players: Player[];
  has_audio: boolean;
  latest_version: string | null;
  update_available: boolean;
  last_update: LastUpdate | null;
}

export enum SettingId {
  Mode = 1,
  Players = 2,
  MicMuted = 3,
  MicGain = 4,
  Deadzone = 5,
  TxPower = 6,
  AutoPair = 7,
}

export enum ActionId {
  Identify = 1,
  Pair = 2,
  Update = 3,
  Reboot = 4,
}

export interface SetResult {
  ok: boolean;
  reboots?: boolean;
  error?: "not_ready" | "invalid" | "refused";
}

export interface ActionResult {
  ok: boolean;
  error?: "not_ready" | "invalid" | "refused";
}

export interface PluginSettings {
  low_battery_threshold: number;
  notifications: boolean;
  release_repo: string;
  mock: boolean;
}

export interface BatteryLowEvent {
  dongle: string; // display name
  player: number; // 1-based
  battery: number;
}
