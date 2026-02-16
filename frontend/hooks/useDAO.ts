"use client";

import { useReadContract, useReadContracts, useWriteContract, useAccount, useWaitForTransactionReceipt } from "wagmi";
import { formatUnits, parseUnits, type Address } from "viem";
import { DAO_ABI, TOKEN_ABI } from "@/contracts/abi";
import { DAO_ADDRESS, TOKEN_ADDRESS } from "@/contracts/addresses";

export const PROPOSAL_STATES = ["Pending", "Active", "Succeeded", "Defeated", "Executed", "Canceled"] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];

export interface Proposal {
  id: number;
  proposer: Address;
  description: string;
  target: Address;
  value: bigint;
  startTime: bigint;
  endTime: bigint;
  forVotes: bigint;
  againstVotes: bigint;
  executed: boolean;
  canceled: boolean;
  state: ProposalState;
}

// Read proposal count
export function useProposalCount() {
  return useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "proposalCount",
  });
}

// Read single proposal
export function useProposal(id: number) {
  const proposal = useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "getProposal",
    args: [BigInt(id)],
    query: { enabled: id > 0 },
  });

  const state = useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "getProposalState",
    args: [BigInt(id)],
    query: { enabled: id > 0 },
  });

  const parsed: Proposal | undefined =
    proposal.data && state.data !== undefined
      ? {
          id,
          proposer: proposal.data[0],
          description: proposal.data[1],
          target: proposal.data[2],
          value: proposal.data[3],
          startTime: proposal.data[4],
          endTime: proposal.data[5],
          forVotes: proposal.data[6],
          againstVotes: proposal.data[7],
          executed: proposal.data[8],
          canceled: proposal.data[9],
          state: PROPOSAL_STATES[state.data] ?? "Pending",
        }
      : undefined;

  return {
    data: parsed,
    isLoading: proposal.isLoading || state.isLoading,
    refetch: () => { proposal.refetch(); state.refetch(); },
  };
}

// Read DAO config
export function useDAOConfig() {
  const results = useReadContracts({
    contracts: [
      { address: DAO_ADDRESS, abi: DAO_ABI, functionName: "proposalThreshold" },
      { address: DAO_ADDRESS, abi: DAO_ABI, functionName: "quorum" },
      { address: TOKEN_ADDRESS, abi: TOKEN_ABI, functionName: "symbol" },
      { address: TOKEN_ADDRESS, abi: TOKEN_ABI, functionName: "decimals" },
    ],
  });

  return {
    threshold: results.data?.[0]?.result as bigint | undefined,
    quorum: results.data?.[1]?.result as bigint | undefined,
    symbol: (results.data?.[2]?.result as string) ?? "DGOV",
    decimals: (results.data?.[3]?.result as number) ?? 18,
    isLoading: results.isLoading,
  };
}

// Token balance + allowance for connected wallet
export function useTokenBalance() {
  const { address } = useAccount();

  const balance = useReadContract({
    address: TOKEN_ADDRESS,
    abi: TOKEN_ABI,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: !!address },
  });

  const allowance = useReadContract({
    address: TOKEN_ADDRESS,
    abi: TOKEN_ABI,
    functionName: "allowance",
    args: [address!, DAO_ADDRESS],
    query: { enabled: !!address },
  });

  return {
    balance: balance.data as bigint | undefined,
    allowance: allowance.data as bigint | undefined,
    formatted: balance.data ? formatUnits(balance.data, 18) : "0",
    isLoading: balance.isLoading,
    refetch: () => { balance.refetch(); allowance.refetch(); },
  };
}

// Voter info for a specific proposal
export function useVoterInfo(proposalId: number) {
  const { address } = useAccount();

  return useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "getVoterInfo",
    args: [BigInt(proposalId), address!],
    query: { enabled: !!address && proposalId > 0 },
  });
}

// Proposal winner (only after voting ended)
export function useProposalWinner(proposalId: number, enabled: boolean) {
  return useReadContract({
    address: DAO_ADDRESS,
    abi: DAO_ABI,
    functionName: "getProposalWinner",
    args: [BigInt(proposalId)],
    query: { enabled: enabled && proposalId > 0 },
  });
}

// Write hooks
export function useApproveTokens() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const approve = async (amount: bigint) => {
    await writeContractAsync({
      address: TOKEN_ADDRESS,
      abi: TOKEN_ABI,
      functionName: "approve",
      args: [DAO_ADDRESS, amount],
    });
  };

  return { approve, isPending, isConfirming, isSuccess };
}

export function useCreateProposal() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const create = async (
    description: string,
    target: Address,
    callData: `0x${string}`,
    value: bigint,
    startTime: bigint,
    endTime: bigint
  ) => {
    await writeContractAsync({
      address: DAO_ADDRESS,
      abi: DAO_ABI,
      functionName: "createProposal",
      args: [description, target, callData, value, startTime, endTime],
    });
  };

  return { create, isPending, isConfirming, isSuccess, hash };
}

export function useCastVote() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const castVote = async (proposalId: number, support: boolean, numVotes: bigint) => {
    await writeContractAsync({
      address: DAO_ADDRESS,
      abi: DAO_ABI,
      functionName: "vote",
      args: [BigInt(proposalId), support, numVotes],
    });
  };

  return { castVote, isPending, isConfirming, isSuccess };
}

export function useExecuteProposal() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const execute = async (proposalId: number) => {
    await writeContractAsync({
      address: DAO_ADDRESS,
      abi: DAO_ABI,
      functionName: "executeProposal",
      args: [BigInt(proposalId)],
    });
  };

  return { execute, isPending, isConfirming, isSuccess };
}

export function useReclaimTokens() {
  const { writeContractAsync, data: hash, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

  const reclaim = async (proposalId: number) => {
    await writeContractAsync({
      address: DAO_ADDRESS,
      abi: DAO_ABI,
      functionName: "reclaimTokens",
      args: [BigInt(proposalId)],
    });
  };

  return { reclaim, isPending, isConfirming, isSuccess };
}
