import { useEffect, useState } from "react";
import { listDongles } from "../api/backend";
import type { Dongle } from "../api/types";

// One copy of the dongle list for every view: filled by list_dongles() at
// load, then replaced by each dongles_changed event (index.tsx).
let current: Dongle[] | null = null;
const subscribers = new Set<(d: Dongle[] | null) => void>();

export function setDongles(list: Dongle[]) {
  current = list;
  subscribers.forEach((fn) => fn(current));
}

export async function loadDongles() {
  try {
    setDongles(await listDongles());
  } catch (e) {
    console.error("[Stadiacast Adapter] list_dongles failed", e);
  }
}

/** null until the first list arrives. */
export function useDongles(): Dongle[] | null {
  const [dongles, setState] = useState(current);
  useEffect(() => {
    subscribers.add(setState);
    setState(current);
    return () => {
      subscribers.delete(setState);
    };
  }, []);
  return dongles;
}

export function useDongle(id: string): Dongle | null | undefined {
  const dongles = useDongles();
  if (dongles === null) return undefined; // still loading
  return dongles.find((d) => d.id === id) ?? null;
}
