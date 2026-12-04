import { signalBars } from "../utils/format";

/** Four bars from the controller's Wi-Fi signal at the dongle; dimmed when unknown. */
export function SignalBars({ dbm }: { dbm: number }) {
  const bars = signalBars(dbm);
  const title = bars === null ? "Signal unknown" : `Signal ${dbm} dBm`;
  return (
    <span title={title} style={{ display: "inline-flex", alignItems: "flex-end", gap: "2px", height: "1em" }}>
      {[1, 2, 3, 4].map((n) => (
        <span
          key={n}
          style={{
            width: "4px",
            height: `${n * 25}%`,
            background: "currentColor",
            opacity: bars !== null && n <= bars ? 1 : 0.25,
          }}
        />
      ))}
    </span>
  );
}
