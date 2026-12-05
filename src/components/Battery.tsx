import { ChargeState, Player } from "../api/types";

const LOW = "#ff6464";
const CHARGING = "#f2c94c";
const FULL = "#59bf40";

/** Charge bar that fills the free width, then the percentage in a fixed slot. */
export function Battery({ player, low }: { player: Player; low: number }) {
  const { battery, charge } = player;
  const unknown = battery < 0;
  const full = charge === ChargeState.Full;
  const charging = charge === ChargeState.Charging;
  const isLow = !unknown && battery < low && !charging && !full;
  const color = full ? FULL : charging ? CHARGING : isLow ? LOW : undefined;
  const level = full ? 100 : unknown ? 0 : battery;

  return (
    <>
      <span
        title={charging ? "Charging" : undefined}
        style={{
          position: "relative",
          flex: "1 1 auto",
          minWidth: "2em",
          height: "0.75em",
          marginRight: "4px",
          border: `1.5px ${unknown ? "dashed" : "solid"} ${color ?? "currentColor"}`,
          borderRadius: "3px",
          opacity: unknown ? 0.5 : 1,
        }}
      >
        {/* the battery's tip */}
        <span
          style={{
            position: "absolute",
            right: "-5px",
            top: "25%",
            width: "3px",
            height: "50%",
            borderRadius: "0 1px 1px 0",
            background: color ?? "currentColor",
          }}
        />
        <span
          style={{
            position: "absolute",
            left: "1.5px",
            top: "1.5px",
            bottom: "1.5px",
            width: `calc(${level / 100} * (100% - 3px))`,
            borderRadius: "1.5px",
            background: color ?? "currentColor",
          }}
        />
        {charging && (
          <svg
            viewBox="0 0 12 16"
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              height: "1.3em",
              transform: "translate(-50%, -50%)",
              overflow: "visible",
            }}
          >
            <path d="M7.5 0 0 9.5h4.5L3.5 16 12 6.5H7z" fill="#1b1f26" stroke={CHARGING} strokeWidth="1.2" />
          </svg>
        )}
      </span>
      <span
        style={{
          flex: "none",
          width: "3em",
          textAlign: "right",
          fontVariantNumeric: "tabular-nums",
          color: color,
          opacity: unknown ? 0.6 : 1,
        }}
      >
        {unknown ? "?" : `${level}%`}
      </span>
    </>
  );
}
