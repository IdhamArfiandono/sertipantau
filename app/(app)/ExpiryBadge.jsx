// Badge rule 5.7: "Segera Kedaluwarsa (n hari)" atau "Kedaluwarsa".
// Dipakai di dashboard, daftar klien, dan detail klien.
import { EXPIRY_STATUS } from "@/lib/rules/expiry";
import Badge from "./Badge";

/** @param {{ expiry: ReturnType<import("@/lib/rules/expiry").getExpiryStatus> }} props */
export default function ExpiryBadge({ expiry }) {
  if (!expiry) return null;
  return <Badge tone={expiry.status === EXPIRY_STATUS.EXPIRED ? "merah" : "oranye"}>{expiry.label}</Badge>;
}
