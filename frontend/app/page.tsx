"use client";

import Link from "next/link";
import { useProposalCount, useProposal, useDAOConfig } from "@/hooks/useDAO";
import { ProposalCard } from "@/components/ProposalCard";
import { formatUnits } from "viem";

function ProposalLoader({ id }: { id: number }) {
  const { data, isLoading } = useProposal(id);
  if (isLoading) return <div className="skeleton h-28 w-full rounded-xl" />;
  if (!data) return null;
  return <ProposalCard proposal={data} />;
}

export default function Dashboard() {
  const { data: count, isLoading: countLoading } = useProposalCount();
  const { threshold, quorum, symbol, isLoading: configLoading } = useDAOConfig();

  const proposalCount = count ? Number(count) : 0;
  const ids = Array.from({ length: proposalCount }, (_, i) => proposalCount - i);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold">Quadratic Voting DAO</h1>
          <p className="opacity-60 mt-1">Governance with quadratic cost: N votes = N&sup2; tokens</p>
        </div>
        <Link href="/proposals/create" className="btn btn-primary">
          + New Proposal
        </Link>
      </div>

      {/* Stats */}
      <div className="stats stats-horizontal bg-base-200 w-full">
        <div className="stat">
          <div className="stat-title">Proposals</div>
          <div className="stat-value">
            {countLoading ? <span className="loading loading-dots loading-sm" /> : proposalCount}
          </div>
        </div>
        <div className="stat">
          <div className="stat-title">Proposal Threshold</div>
          <div className="stat-value text-lg">
            {threshold ? `${formatUnits(threshold, 18)} ${symbol}` : "..."}
          </div>
        </div>
        <div className="stat">
          <div className="stat-title">Quorum</div>
          <div className="stat-value text-lg">
            {quorum !== undefined ? `${quorum.toString()} votes` : "..."}
          </div>
        </div>
      </div>

      {/* Proposals list */}
      <div>
        <h2 className="text-xl font-semibold mb-4">All Proposals</h2>
        {countLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : proposalCount === 0 ? (
          <div className="text-center py-16 opacity-50">
            <p className="text-lg">No proposals yet.</p>
            <Link href="/proposals/create" className="btn btn-primary btn-sm mt-4">
              Create the first one
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {ids.map((id) => (
              <ProposalLoader key={id} id={id} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
