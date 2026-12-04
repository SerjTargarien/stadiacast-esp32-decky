// Values the firmware accepts (docs/PLAN.md section 4). Mode names are short for the narrow panel.

export const WEB_PANEL = "http://192.168.4.1";

export const MODES = [
  { value: 0, label: "Stadia" },
  { value: 1, label: "XInput" },
  { value: 2, label: "DS4" },
  { value: 3, label: "Switch" },
  { value: 4, label: "DS3" },
];
export const SINGLE_PLAYER_MODES = [2, 3, 4]; // run as XInput with more than 1 player
export const XINPUT = 1;

export const PLAYER_COUNTS = [1, 2, 3, 4];

export const MIC_GAINS = [
  { value: 256, label: "1.0x" },
  { value: 384, label: "1.5x" },
  { value: 512, label: "2.0x" },
  { value: 640, label: "2.5x" },
];

export const DEADZONES = [
  { value: 0, label: "0% (raw)" },
  { value: 1310, label: "4%" },
  { value: 2621, label: "8%" },
];

export const LOW_BATTERY_THRESHOLDS = [10, 15, 20, 25, 30];
