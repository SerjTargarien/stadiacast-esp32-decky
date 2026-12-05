import { MODES, SINGLE_PLAYER_MODES, XINPUT } from "../constants";

export const modeName = (mode: number) => MODES.find((m) => m.value === mode)?.label ?? `Mode ${mode}`;

/** 0-4 bars; null when unknown. */
export function signalBars(dbm: number): number | null {
  if (dbm <= -127) return null;
  if (dbm >= -55) return 4;
  if (dbm >= -65) return 3;
  if (dbm >= -75) return 2;
  if (dbm >= -85) return 1;
  return 0;
}

/** The mode the dongle runs as: XInput when a 1-player mode is set with more players. */
export const effectiveMode = (st: { mode: number; players: number }) =>
  st.players > 1 && SINGLE_PLAYER_MODES.includes(st.mode) ? XINPUT : st.mode;
