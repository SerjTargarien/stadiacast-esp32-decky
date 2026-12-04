import { MODES } from "../constants";

export const modeName = (mode: number) => MODES.find((m) => m.value === mode)?.label ?? `Mode ${mode}`;

export const gainLabel = (q8: number) => `${(q8 / 256).toFixed(1)}x`;

export const deadzonePercent = (dz: number) => `${Math.round((dz * 100) / 32767)}%`;

/** 0-4 bars; null when unknown. */
export function signalBars(dbm: number): number | null {
  if (dbm <= -127) return null;
  if (dbm >= -55) return 4;
  if (dbm >= -65) return 3;
  if (dbm >= -75) return 2;
  if (dbm >= -85) return 1;
  return 0;
}

export const dongleTitle = (name: string) => `Dongle ${name}`;
