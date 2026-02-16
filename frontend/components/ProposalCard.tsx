"use client";

import Link from "next/link";
import { ProposalStatusBadge } from "./ProposalStatusBadge";
import { type Proposal } from "@/hooks/useDAO";

export function ProposalCard({ proposal }: { proposal: Proposal }) {
  const total = Number(proposal.forVotes) + Number(proposal.againstVotes);
  const forPct = total > 0 ? (Number(proposal.forVotes) / total) * 100 : 50;

  const startDate = new Date(Number(proposal.startTime) * 1000).toLocaleString();
  const endDate = new Date(Number(proposal.endTime) * 1000).toLocaleString();

  return (
    <Link href={`/proposals/${proposal.id}`} className="block">
      <div className="card bg-base-200 hover:bg-base-300 transition-colors cursor-pointer">
        <div className="card-body p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-xs opacity-50">#{proposal.id}</span>
                <ProposalStatusBadge state={proposal.state} />
              </div>
              <h3 className="font-semibold truncate">{proposal.description}</h3>
            </div>
            <div className="text-right text-sm shrink-0">
              <div className="font-mono">{proposal.forVotes.toString()} / {proposal.againstVotes.toString()}</div>
              <div className="text-xs opacity-50">for / against</div>
            </div>
          </div>

          {/* Vote progress bar */}
          {total > 0 && (
            <div className="w-full bg-error/30 rounded-full h-2 mt-2">
              <div
                className="bg-success h-2 rounded-full transition-all"
                style={{ width: `${forPct}%` }}
              />
            </div>
          )}

          <div className="flex justify-between text-xs opacity-50 mt-2">
            <span>Start: {startDate}</span>
            <span>End: {endDate}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
