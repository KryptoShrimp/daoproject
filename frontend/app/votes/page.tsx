"use client";

import { useState } from "react";
import { useProposalCount, useProposal, useDAOConfig } from "@/hooks/useDAO";
import { useReadContract } from "wagmi";
import { DAO_ABI } from "@/contracts/abi";
import { DAO_ADDRESS } from "@/contracts/addresses";

interface VoteRecord {
  proposalId: number;
  voter: string;
  direction: string;
  votes: string;
  tokensCost: string;
}

function ProposalVoteRow({ proposalId, voter }: { proposalId: number; voter?: string }) {
  const { data } = useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "getVoterInfo",
    args: [BigInt(proposalId), voter as `0x${string}`],
    query: { enabled: !!voter },
  });

  if (!data || !data[0]) return null;

  return (
    <tr>
      <td className="font-mono">#{proposalId}</td>
      <td className="font-mono text-xs">{voter?.slice(0, 6)}...{voter?.slice(-4)}</td>
      <td>
        <span className={`badge badge-sm ${data[1] ? "badge-success" : "badge-error"}`}>
          {data[1] ? "For" : "Against"}
        </span>
      </td>
      <td className="font-mono">{data[2].toString()}</td>
      <td className="font-mono">{data[2].toString()}&sup2; = {(data[2] * data[2]).toString()}</td>
    </tr>
  );
}

export default function VoteHistoryPage() {
  const { data: count } = useProposalCount();
  const { symbol } = useDAOConfig();
  const [searchAddress, setSearchAddress] = useState("");

  const proposalCount = count ? Number(count) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Vote History</h1>
        <p className="opacity-60 mt-1">
          All votes are stored on-chain and indexed via TheGraph for fast querying.
          Enter a wallet address below to look up their votes.
        </p>
      </div>

      {/* Address search */}
      <div className="form-control">
        <label className="label"><span className="label-text">Voter Address</span></label>
        <input
          type="text"
          className="input input-bordered font-mono"
          placeholder="0x..."
          value={searchAddress}
          onChange={(e) => setSearchAddress(e.target.value)}
        />
      </div>

      {searchAddress && searchAddress.startsWith("0x") && searchAddress.length === 42 ? (
        <div className="overflow-x-auto">
          <table className="table table-zebra w-full">
            <thead>
              <tr>
                <th>Proposal</th>
                <th>Voter</th>
                <th>Direction</th>
                <th>Votes</th>
                <th>Token Cost ({symbol})</th>
              </tr>
            </thead>
            <tbody>
              {proposalCount === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center opacity-50">No proposals yet</td>
                </tr>
              ) : (
                Array.from({ length: proposalCount }, (_, i) => i + 1).map((pid) => (
                  <ProposalVoteRow key={pid} proposalId={pid} voter={searchAddress} />
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-12 opacity-50">
          <p>Enter a valid Ethereum address to view their voting history across all proposals.</p>
          <div className="mt-6 card bg-base-200 p-6 text-left max-w-lg mx-auto">
            <h3 className="font-semibold mb-2">TheGraph Integration</h3>
            <p className="text-sm">
              Once the subgraph is deployed, this page will query TheGraph for fast, indexed vote data.
              The subgraph schema is in <code>subgraph/schema.graphql</code> and indexes
              every <code>VoteCast</code> event with voter, direction, votes, and token cost.
            </p>
            <pre className="mt-3 text-xs bg-base-300 p-3 rounded overflow-x-auto">{`{
  votes(where: { voter: "0x..." }) {
    proposal { id description }
    support
    votes
    tokensCost
    timestamp
  }
}`}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
