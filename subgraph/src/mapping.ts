import { BigInt, Bytes } from "@graphprotocol/graph-ts";
import {
  ProposalCreated,
  VoteCast,
  ProposalExecuted,
  ProposalCanceled,
  TokensReclaimed,
} from "../generated/QuadraticVotingDAO/QuadraticVotingDAO";
import {
  Proposal,
  Vote,
  Voter,
  TokenReclamation,
  DAOStats,
} from "../generated/schema";

const DAO_STATS_ID = "dao-stats";

function getOrCreateDAOStats(): DAOStats {
  let stats = DAOStats.load(DAO_STATS_ID);
  if (stats == null) {
    stats = new DAOStats(DAO_STATS_ID);
    stats.totalProposals = BigInt.zero();
    stats.totalVotesCast = BigInt.zero();
    stats.totalTokensLocked = BigInt.zero();
    stats.totalExecuted = BigInt.zero();
    stats.totalCanceled = BigInt.zero();
  }
  return stats;
}

function getOrCreateVoter(address: Bytes): Voter {
  let voter = Voter.load(address.toHexString());
  if (voter == null) {
    voter = new Voter(address.toHexString());
    voter.totalVotesCast = BigInt.zero();
    voter.totalTokensSpent = BigInt.zero();
    voter.proposalsVotedOn = BigInt.zero();
  }
  return voter;
}

// ---------------------------------------------------------------------------
//  ProposalCreated
// ---------------------------------------------------------------------------

export function handleProposalCreated(event: ProposalCreated): void {
  let id = event.params.proposalId.toString();
  let proposal = new Proposal(id);

  proposal.proposalId = event.params.proposalId;
  proposal.proposer = event.params.proposer;
  proposal.description = event.params.description;
  proposal.target = event.params.target;
  proposal.value = event.params.value;
  proposal.startTime = event.params.startTime;
  proposal.endTime = event.params.endTime;
  proposal.forVotes = BigInt.zero();
  proposal.againstVotes = BigInt.zero();
  proposal.executed = false;
  proposal.canceled = false;
  proposal.createdAt = event.block.timestamp;
  proposal.createdTx = event.transaction.hash;
  proposal.save();

  let stats = getOrCreateDAOStats();
  stats.totalProposals = stats.totalProposals.plus(BigInt.fromI32(1));
  stats.save();
}

// ---------------------------------------------------------------------------
//  VoteCast — stores every vote for requirement 7
// ---------------------------------------------------------------------------

export function handleVoteCast(event: VoteCast): void {
  let proposalId = event.params.proposalId.toString();
  let voterAddr = event.params.voter;
  let voteId = proposalId + "-" + voterAddr.toHexString();

  // Update proposal tallies
  let proposal = Proposal.load(proposalId);
  if (proposal != null) {
    proposal.forVotes = event.params.newForVotes;
    proposal.againstVotes = event.params.newAgainstVotes;
    proposal.save();
  }

  // Create Vote entity
  let vote = new Vote(voteId);
  vote.proposal = proposalId;
  vote.voter = voterAddr.toHexString();
  vote.support = event.params.support;
  vote.votes = event.params.votes;
  vote.tokensCost = event.params.tokensCost;
  vote.newForVotes = event.params.newForVotes;
  vote.newAgainstVotes = event.params.newAgainstVotes;
  vote.timestamp = event.block.timestamp;
  vote.transaction = event.transaction.hash;
  vote.save();

  // Update Voter aggregate
  let voter = getOrCreateVoter(voterAddr);
  voter.totalVotesCast = voter.totalVotesCast.plus(event.params.votes);
  voter.totalTokensSpent = voter.totalTokensSpent.plus(event.params.tokensCost);
  voter.proposalsVotedOn = voter.proposalsVotedOn.plus(BigInt.fromI32(1));
  voter.save();

  // Update DAO stats
  let stats = getOrCreateDAOStats();
  stats.totalVotesCast = stats.totalVotesCast.plus(event.params.votes);
  stats.totalTokensLocked = stats.totalTokensLocked.plus(event.params.tokensCost);
  stats.save();
}

// ---------------------------------------------------------------------------
//  ProposalExecuted
// ---------------------------------------------------------------------------

export function handleProposalExecuted(event: ProposalExecuted): void {
  let proposal = Proposal.load(event.params.proposalId.toString());
  if (proposal != null) {
    proposal.executed = true;
    proposal.executor = event.params.executor;
    proposal.save();
  }

  let stats = getOrCreateDAOStats();
  stats.totalExecuted = stats.totalExecuted.plus(BigInt.fromI32(1));
  stats.save();
}

// ---------------------------------------------------------------------------
//  ProposalCanceled
// ---------------------------------------------------------------------------

export function handleProposalCanceled(event: ProposalCanceled): void {
  let proposal = Proposal.load(event.params.proposalId.toString());
  if (proposal != null) {
    proposal.canceled = true;
    proposal.save();
  }

  let stats = getOrCreateDAOStats();
  stats.totalCanceled = stats.totalCanceled.plus(BigInt.fromI32(1));
  stats.save();
}

// ---------------------------------------------------------------------------
//  TokensReclaimed
// ---------------------------------------------------------------------------

export function handleTokensReclaimed(event: TokensReclaimed): void {
  let proposalId = event.params.proposalId.toString();
  let voterAddr = event.params.voter;
  let reclaimId = proposalId + "-" + voterAddr.toHexString();

  let reclamation = new TokenReclamation(reclaimId);
  reclamation.proposal = proposalId;
  reclamation.voter = voterAddr.toHexString();
  reclamation.amount = event.params.amount;
  reclamation.timestamp = event.block.timestamp;
  reclamation.transaction = event.transaction.hash;
  reclamation.save();

  // Reduce total locked in stats
  let stats = getOrCreateDAOStats();
  stats.totalTokensLocked = stats.totalTokensLocked.minus(event.params.amount);
  stats.save();
}
