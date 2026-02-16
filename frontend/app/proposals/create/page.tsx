"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { type Address } from "viem";
import { useAccount } from "wagmi";
import { useCreateProposal, useDAOConfig, useTokenBalance } from "@/hooks/useDAO";
import { formatUnits } from "viem";

export default function CreateProposalPage() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const { threshold, symbol, decimals } = useDAOConfig();
  const { balance } = useTokenBalance();
  const { create, isPending, isConfirming, isSuccess } = useCreateProposal();

  const [description, setDescription] = useState("");
  const [target, setTarget] = useState("");
  const [callData, setCallData] = useState("");
  const [ethValue, setEthValue] = useState("0");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");

  const belowThreshold =
    threshold !== undefined && balance !== undefined && balance < threshold;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!description.trim()) { setError("Description is required"); return; }
    if (!startDate || !endDate) { setError("Start and end dates are required"); return; }

    const startUnix = BigInt(Math.floor(new Date(startDate).getTime() / 1000));
    const endUnix = BigInt(Math.floor(new Date(endDate).getTime() / 1000));
    const nowUnix = BigInt(Math.floor(Date.now() / 1000));

    if (startUnix <= nowUnix) { setError("Start time must be in the future"); return; }
    if (endUnix <= startUnix) { setError("End time must be after start time"); return; }
    if (endUnix - startUnix < 3600n) { setError("Minimum 1 hour voting period"); return; }

    try {
      await create(
        description,
        (target || "0x0000000000000000000000000000000000000000") as Address,
        (callData || "0x") as `0x${string}`,
        BigInt(Math.floor(Number(ethValue) * 1e18)),
        startUnix,
        endUnix
      );
      router.push("/");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Transaction failed");
    }
  };

  // Set default start to +1 hour, end to +1 day + 1 hour
  const setDefaults = () => {
    const now = new Date();
    const start = new Date(now.getTime() + 3600000);
    const end = new Date(now.getTime() + 90000000);
    setStartDate(toLocalDatetime(start));
    setEndDate(toLocalDatetime(end));
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Create Proposal</h1>

      {!isConnected ? (
        <div className="alert alert-warning">Connect your wallet to create a proposal.</div>
      ) : belowThreshold ? (
        <div className="alert alert-error">
          You need at least {threshold ? formatUnits(threshold, decimals) : "?"} {symbol} to create a proposal.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Description */}
          <div className="form-control">
            <label className="label"><span className="label-text">Description *</span></label>
            <textarea
              className="textarea textarea-bordered h-24"
              placeholder="What should the DAO do?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {/* Timing — standard date/time, NOT block numbers (req 8) */}
          <div className="grid grid-cols-2 gap-4">
            <div className="form-control">
              <label className="label">
                <span className="label-text">Voting Start *</span>
              </label>
              <input
                type="datetime-local"
                className="input input-bordered"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="form-control">
              <label className="label">
                <span className="label-text">Voting End *</span>
              </label>
              <input
                type="datetime-local"
                className="input input-bordered"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-xs" onClick={setDefaults}>
            Set defaults (+1h start, +25h end)
          </button>

          {/* Advanced: target, calldata, value */}
          <div className="collapse collapse-arrow bg-base-200">
            <input type="checkbox" />
            <div className="collapse-title font-medium">Advanced: On-chain Action</div>
            <div className="collapse-content space-y-3">
              <div className="form-control">
                <label className="label"><span className="label-text">Target Contract Address</span></label>
                <input
                  type="text"
                  className="input input-bordered font-mono text-sm"
                  placeholder="0x0000...0000 (leave empty for no action)"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </div>
              <div className="form-control">
                <label className="label"><span className="label-text">Calldata (hex)</span></label>
                <input
                  type="text"
                  className="input input-bordered font-mono text-sm"
                  placeholder="0x (leave empty for no action)"
                  value={callData}
                  onChange={(e) => setCallData(e.target.value)}
                />
              </div>
              <div className="form-control">
                <label className="label"><span className="label-text">ETH Value</span></label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  className="input input-bordered"
                  placeholder="0"
                  value={ethValue}
                  onChange={(e) => setEthValue(e.target.value)}
                />
              </div>
            </div>
          </div>

          {error && <div className="alert alert-error text-sm">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary w-full"
            disabled={isPending || isConfirming}
          >
            {isPending || isConfirming ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              "Create Proposal"
            )}
          </button>

          {isSuccess && (
            <div className="alert alert-success">Proposal created! Redirecting...</div>
          )}
        </form>
      )}
    </div>
  );
}

function toLocalDatetime(d: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
