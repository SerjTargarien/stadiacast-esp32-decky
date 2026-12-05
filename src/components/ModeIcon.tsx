import { BsNintendoSwitch } from "react-icons/bs";
import { FaPlaystation, FaXbox } from "react-icons/fa";
import { SiStadia } from "react-icons/si";
import { effectiveMode, modeName } from "../utils/format";
import type { DongleStatus } from "../api/types";

const ICONS = [SiStadia, FaXbox, FaPlaystation, BsNintendoSwitch, FaPlaystation];

/** The controller the dongle presents itself as (XInput when a 1-player mode has more players). */
export function ModeIcon({ st }: { st: DongleStatus }) {
  const mode = effectiveMode(st);
  const Icon = ICONS[mode];
  return Icon ? <Icon title={modeName(mode)} size="1.1em" /> : null;
}
