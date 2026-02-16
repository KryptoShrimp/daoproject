# Quadratic Voting DAO

A Solidity DAO with quadratic voting built with [Foundry](https://book.getfoundry.sh/) and designed for [TheGraph](https://thegraph.com/) indexing.

Built using guidance from [ethskills.com](https://ethskills.com/) — security patterns, tool selection, and standards.

## How Quadratic Voting Works

Casting **N votes** costs **N² governance tokens**:

| Votes Cast | Token Cost |
|-----------|-----------|
| 1 | 1 |
| 2 | 4 |
| 3 | 9 |
| 5 | 25 |
| 10 | 100 |

This dampens whale influence: 10 people casting 1 vote each (10 tokens total) outweigh 1 person casting 3 votes (9 tokens).

Tokens are locked during voting and returned after the proposal concludes.

## Requirements Covered

1. **Quadratic voting** — `vote(proposalId, support, numVotes)` costs `numVotes²` tokens
2. **ERC-20 balance tracking** — `DAOToken` (ERC-20) determines voting power
3. **Proposal submission** — `createProposal()` with description, target contract, calldata, and ETH value
4. **Vote on proposals** — Vote FOR or AGAINST during the voting window
5. **Autonomous execution** — Anyone can call `executeProposal()` after voting ends if it passed
6. **Winner calculation** — `getProposalWinner()` returns "For", "Against", "Tie", or "No quorum"
7. **Vote storage via TheGraph** — Rich events indexed by a subgraph (see `subgraph/`)
8. **Standard date/time** — Proposals use **Unix timestamps** (real dates), not block numbers

## Contracts

| Contract | Description |
|----------|-------------|
| `DAOToken.sol` | ERC-20 governance token (mintable by owner) |
| `QuadraticVotingDAO.sol` | Main DAO: proposals, voting, execution |

## Proposal Timing

Proposals use **Unix timestamps** — standard seconds since Jan 1, 1970 UTC.

Examples:
- `February 20, 2026 3:00 PM UTC` → `1771599600`
- `March 1, 2026 12:00 PM UTC` → `1772308800`

This means you set proposal times as real-world dates, not blockchain-specific block numbers or "periods" like DAOhaus.

Convert in JavaScript: `Math.floor(new Date("2026-02-20T15:00:00Z").getTime() / 1000)`

## Setup

```bash
# Install dependencies
forge install

# Build
forge build

# Test (30 tests)
forge test -vv

# Deploy (set PRIVATE_KEY in .env)
forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast
```

## TheGraph Subgraph

The `subgraph/` directory contains a complete subgraph for indexing all DAO activity:

- `schema.graphql` — Entities: Proposal, Vote, Voter, TokenReclamation, DAOStats
- `subgraph.yaml` — Manifest mapping contract events to handlers
- `src/mapping.ts` — AssemblyScript handlers for all 5 events

### Deploy the Subgraph

1. Update `subgraph.yaml` with your deployed contract address and start block
2. Install Graph CLI: `npm install -g @graphprotocol/graph-cli`
3. Create and deploy:

```bash
cd subgraph
graph codegen
graph build
graph deploy --studio your-subgraph-name
```

### Example Query

```graphql
{
  proposals(first: 10, orderBy: createdAt, orderDirection: desc) {
    id
    description
    proposer
    forVotes
    againstVotes
    startTime
    endTime
    executed
    votes {
      voter { id }
      support
      votes
      tokensCost
    }
  }
}
```

## Security

Following [ethskills.com/security](https://ethskills.com/security/SKILL.md):

- **CEI pattern** — All state updates happen before external calls
- **ReentrancyGuard** — On all functions with external calls
- **SafeERC20** — For all token transfers
- **Token decimal handling** — Uses `IERC20Metadata.decimals()`, no hardcoded `1e18`
- **Input validation** — Zero checks, bounds checks on all public functions
- **Access control** — Only proposers can cancel their proposals
- **Events** — Every state change emits an event for offchain indexing

## License

MIT
