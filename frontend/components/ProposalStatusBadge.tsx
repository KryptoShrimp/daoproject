import { type ProposalState } from "@/hooks/useDAO";

const BADGE_STYLES: Record<ProposalState, string> = {
  Pending: "badge-warning",
  Active: "badge-info",
  Succeeded: "badge-success",
  Defeated: "badge-error",
  Executed: "badge-accent",
  Canceled: "badge-neutral",
};

export function ProposalStatusBadge({ state }: { state: ProposalState }) {
  return <span className={`badge ${BADGE_STYLES[state]} badge-sm`}>{state}</span>;
}
