"use client";

import { useState } from "react";
import { parseUnits } from "viem";
import { useCastVote, useApproveTokens, useTokenBalance, useVoterInfo, useDAOConfig } from "@/hooks/useDAO";

export function VotingPanel({ proposalId }: { proposalId: number }) {
  const [numVotes, setNumVotes] = useState(1);
  const [support, setSupport] = useState(true);

  const { symbol } = useDAOConfig();
  const { balance, allowance, refetch: refetchToken } = useTokenBalance();
  const voterInfo = useVoterInfo(proposalId);
  const { approve, isPending: isApproving, isConfirming: isApproveConfirming } = useApproveTokens();
  const { castVote, isPending: isVoting, isConfirming: isVoteConfirming } = useCastVote();

  const cost = BigInt(numVotes) * BigInt(numVotes);
  const costWei = cost * BigInt(10 ** 18);
  const hasVoted = voterInfo.data?.[0] ?? false;
  const needsApproval = allowance !== undefined && costWei > allowance;
  const insufficientBalance = balance !== undefined && costWei > balance;

  const handleApprove = async () => {
    try {
      await approve(costWei);
      refetchToken();
    } catch (e) {
      console.error("Approve failed:", e);
    }
  };

  const handleVote = async () => {
    try {
      await castVote(proposalId, support, BigInt(numVotes));
      refetchToken();
      voterInfo.refetch();
    } catch (e) {
      console.error("Vote failed:", e);
    }
  };

  if (hasVoted) {
    const direction = voterInfo.data?.[1] ? "For" : "Against";
    const votes = voterInfo.data?.[2]?.toString() ?? "0";
    return (
      <div className="alert alert-success">
        <span>You voted <strong>{direction}</strong> with <strong>{votes}</strong> quadratic vote(s).</span>
      </div>
    );
  }

  return (
    <div className="card bg-base-200 p-6 space-y-4">
      <h3 className="font-bold text-lg">Cast Your Vote</h3>

      {/* Vote count input */}
      <div className="form-control">
        <label className="label"><span className="label-text">Number of votes</span></label>
        <input
          type="range"
          min={1}
          max={100}
          value={numVotes}
          onChange={(e) => setNumVotes(Number(e.target.value))}
          className="range range-primary"
        />
        <div className="flex justify-between mt-2">
          <input
            type="number"
            min={1}
            value={numVotes}
            onChange={(e) => setNumVotes(Math.max(1, Number(e.target.value)))}
            className="input input-bordered input-sm w-24"
          />
          <div className="text-right">
            <span className="text-2xl font-bold">{cost.toString()}</span>
            <span className="text-sm opacity-60 ml-1">{symbol} cost</span>
          </div>
        </div>
        <p className="text-xs opacity-50 mt-1">
          {numVotes} vote{numVotes > 1 ? "s" : ""} = {numVotes}&sup2; = {cost.toString()} tokens (quadratic cost)
        </p>
      </div>

      {/* Support direction */}
      <div className="flex gap-2">
        <button
          className={`btn flex-1 ${support ? "btn-success" : "btn-outline"}`}
          onClick={() => setSupport(true)}
        >
          For
        </button>
        <button
          className={`btn flex-1 ${!support ? "btn-error" : "btn-outline"}`}
          onClick={() => setSupport(false)}
        >
          Against
        </button>
      </div>

      {/* Action button — SE2 three-button pattern */}
      {insufficientBalance ? (
        <button className="btn btn-disabled w-full">Insufficient {symbol} Balance</button>
      ) : needsApproval ? (
        <button
          className="btn btn-warning w-full"
          onClick={handleApprove}
          disabled={isApproving || isApproveConfirming}
        >
          {isApproving || isApproveConfirming ? (
            <span className="loading loading-spinner loading-sm" />
          ) : (
            `Approve ${cost.toString()} ${symbol}`
          )}
        </button>
      ) : (
        <button
          className="btn btn-primary w-full"
          onClick={handleVote}
          disabled={isVoting || isVoteConfirming}
        >
          {isVoting || isVoteConfirming ? (
            <span className="loading loading-spinner loading-sm" />
          ) : (
            `Vote ${support ? "For" : "Against"} (${numVotes} vote${numVotes > 1 ? "s" : ""})`
          )}
        </button>
      )}
    </div>
  );
}
