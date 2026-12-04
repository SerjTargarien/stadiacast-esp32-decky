import { FaBatteryEmpty, FaBatteryFull, FaBatteryHalf, FaBatteryQuarter, FaBatteryThreeQuarters, FaBolt } from "react-icons/fa";
import { ChargeState, Player } from "../api/types";

const LOW = "#ff6464";

export function BatteryIcon({ player, low }: { player: Player; low: number }) {
  const { battery, charge } = player;
  if (battery < 0) {
    return <span style={{ opacity: 0.6 }}>Battery ?</span>;
  }
  const Icon =
    battery >= 88 ? FaBatteryFull : battery >= 63 ? FaBatteryThreeQuarters : battery >= 38 ? FaBatteryHalf : battery >= 13 ? FaBatteryQuarter : FaBatteryEmpty;
  const charging = charge === ChargeState.Charging;
  const isLow = battery < low && !charging && charge !== ChargeState.Full;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3em", color: isLow ? LOW : undefined }}>
      {charging && <FaBolt title="Charging" />}
      <Icon />
      {charge === ChargeState.Full ? "Full" : `${battery}%`}
    </span>
  );
}
