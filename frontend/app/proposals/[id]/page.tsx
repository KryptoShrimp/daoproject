"use client";

import { use } from "react";
import { useAccount } from "wagmi";
import { formatUnits } from "viem";
import { useProposal, useVoterInfo, useExecuteProposal, useReclaimTokens, useDAOConfig, PROPOSAL_STATES } from "@/hooks/useDAO";
import { ProposalStatusBadge } from "@/components/ProposalStatusBadge";
import { CountdownTimer } from "@/components/CountdownTimer";
import { VotingPanel } from "@/components/VotingPanel";
import { WinnerDisplay } from "@/components/WinnerDisplay";

export default function ProposalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: idStr } = use(params);
  const id = Number(idStr);
  const { isConnected, address } = useAccount();
  const { data: proposal, isLoading, refetch } = useProposal(id);
  const { symbol } = useDAOConfig();
  const voterInfo = useVoterInfo(id);
  const { execute, isPending: isExecuting, isConfirming: isExecConfirming } = useExecuteProposal();
  const { reclaim, isPending: isReclaiming, isConfirming: isReclaimConfirming } = useReclaimTokens();

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <span className="loading loading-spinner loading-lg" />
      </div>
    );
  }

  if (!proposal) {
    return <div className="alert alert-error">Proposal #{id} not found.</div>;
  }

  const now = Math.floor(Date.now() / 1000);
  const votingStarted = now >= Number(proposal.startTime);
  const votingEnded = now >= Number(proposal.endTime);
  const isActive = votingStarted && !votingEnded;
  const canExecute = proposal.state === "Succeeded";
  const tokensLocked = voterInfo.data?.[3] ?? 0n;
  const canReclaim = votingEnded && tokensLocked > 0n;
  const total = Number(proposal.forVotes) + Number(proposal.againstVotes);
  const forPct = total > 0 ? (Number(proposal.forVotes) / total) * 100 : 0;

  const handleExecute = async () => {
    try { await execute(id); refetch(); } catch (e) { console.error(e); }
  };

  const handleReclaim = async () => {
    try { await reclaim(id); voterInfo.refetch(); } catch (e) { console.error(e); }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <span className="font-mono opacity-50">Proposal #{id}</span>
          <ProposalStatusBadge state={proposal.state} />
        </div>
        <h1 className="text-2xl font-bold">{proposal.description}</h1>
        <p className="text-sm opacity-50 mt-1">
          Proposed by <span className="font-mono">{proposal.proposer}</span>
        </p>
      </div>

      {/* Timing */}
      <div className="card bg-base-200 p-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm opacity-50">Voting Start</p>
            <p className="font-semibold">{new Date(Number(proposal.startTime) * 1000).toLocaleString()}</p>
          </div>
          <div>
            <p className="text-sm opacity-50">Voting End</p>
            <p className="font-semibold">{new Date(Number(proposal.endTime) * 1000).toLocaleString()}</p>
          </div>
        </div>
        <div className="mt-3">
          {!votingStarted && <CountdownTimer targetTime={proposal.startTime} label="Voting starts in" />}
          {isActive && <CountdownTimer targetTime={proposal.endTime} label="Time remaining" />}
          {votingEnded && <p className="text-sm font-semibold text-success">Voting has ended</p>}
        </div>
      </div>

      {/* Vote tallies */}
      <div className="card bg-base-200 p-5">
        <h3 className="font-semibold mb-3">Vote Tallies (Quadratic Votes)</h3>
        <div className="flex justify-between mb-2">
          <span className="text-success font-bold">For: {proposal.forVotes.toString()}</span>
          <span className="text-error font-bold">Against: {proposal.againstVotes.toString()}</span>
        </div>
        <div className="w-full bg-error/30 rounded-full h-4">
          <div
            className="bg-success h-4 rounded-full transition-all duration-500"
            style={{ width: `${total > 0 ? forPct : 50}%` }}
          />
        </div>
        <p className="text-xs opacity-50 mt-2">Total: {total} quadratic votes</p>
      </div>

      {/* Winner display */}
      <WinnerDisplay proposalId={id} votingEnded={votingEnded && !proposal.canceled} />

      {/* Voting panel — only show during active voting */}
      {isActive && isConnected && <VotingPanel proposalId={id} />}

      {!isActive && !votingEnded && !isConnected && (
        <div className="alert alert-info">Connect your wallet to vote when voting opens.</div>
      )}

      {/* Execute button — autonomous execution (req 5) */}
      {canExecute && (
        <button
          className="btn btn-accent w-full"
          onClick={handleExecute}
          disabled={isExecuting || isExecConfirming}
        >
          {isExecuting || isExecConfirming ? (
            <span className="loading loading-spinner loading-sm" />
          ) : (
            "Execute Proposal"
          )}
        </button>
      )}

      {/* Reclaim tokens */}
      {canReclaim && (
        <button
          className="btn btn-outline w-full"
          onClick={handleReclaim}
          disabled={isReclaiming || isReclaimConfirming}
        >
          {isReclaiming || isReclaimConfirming ? (
            <span className="loading loading-spinner loading-sm" />
          ) : (
            `Reclaim ${formatUnits(tokensLocked, 18)} ${symbol}`
          )}
        </button>
      )}

      {/* On-chain action details */}
      {proposal.target !== "0x0000000000000000000000000000000000000000" && (
        <div className="card bg-base-200 p-5">
          <h3 className="font-semibold mb-2">On-chain Action</h3>
          <div className="space-y-1 text-sm font-mono">
            <p>Target: {proposal.target}</p>
            {proposal.value > 0n && <p>ETH Value: {formatUnits(proposal.value, 18)} ETH</p>}
          </div>
        </div>
      )}
    </div>
  );
}
