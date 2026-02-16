"use client";

import { useProposalWinner } from "@/hooks/useDAO";
import { formatUnits } from "viem";

const RESULT_STYLES: Record<string, string> = {
  For: "alert-success",
  Against: "alert-error",
  Tie: "alert-warning",
  "No quorum": "alert-info",
};

export function WinnerDisplay({ proposalId, votingEnded }: { proposalId: number; votingEnded: boolean }) {
  const { data, isLoading } = useProposalWinner(proposalId, votingEnded);

  if (!votingEnded || isLoading || !data) return null;

  const [result, forVotes, againstVotes, totalVotes, quorumReached] = data;

  return (
    <div className={`alert ${RESULT_STYLES[result] ?? "alert-info"} mt-4`}>
      <div>
        <h3 className="font-bold text-lg">Result: {result}</h3>
        <div className="text-sm mt-1 space-y-1">
          <p>For: {forVotes.toString()} votes | Against: {againstVotes.toString()} votes</p>
          <p>Total: {totalVotes.toString()} votes | Quorum: {quorumReached ? "Reached" : "Not reached"}</p>
        </div>
      </div>
    </div>
  );
}
