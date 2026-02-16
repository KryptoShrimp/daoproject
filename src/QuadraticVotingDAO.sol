// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title QuadraticVotingDAO
/// @notice A DAO with quadratic voting: casting N votes costs N^2 governance tokens.
/// @dev Proposal timing uses Unix timestamps (standard date/time), NOT block numbers.
///
///  Requirements covered:
///   1. Quadratic voting — cost = votes^2 tokens
///   2. Track balance/votes via ERC-20 governance token
///   3. Submit proposals with target + calldata
///   4. Vote for or against a proposal
///   5. Autonomous execution once voting ends
///   6. Calculate proposal winner (for / against / tie / no quorum)
///   7. Rich events for TheGraph indexing of all votes
///   8. Proposal timing in standard Unix timestamps (real dates), not block numbers
contract QuadraticVotingDAO is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // -----------------------------------------------------------------------
    //  Types
    // -----------------------------------------------------------------------

    enum ProposalState {
        Pending,    // Created but voting hasn't started
        Active,     // Voting window is open
        Succeeded,  // Voting ended, forVotes > againstVotes, quorum met
        Defeated,   // Voting ended, did not pass
        Executed,   // Proposal action was executed
        Canceled    // Proposer canceled before execution
    }

    struct Proposal {
        uint256 id;
        address proposer;
        string description;
        address target;       // Contract to call on execution
        bytes callData;       // Encoded function call
        uint256 value;        // ETH to send with the call
        uint256 startTime;    // Unix timestamp — e.g. 1771599600 = Feb 20 2026 15:00 UTC
        uint256 endTime;      // Unix timestamp — standard date/time, NOT block numbers
        uint256 forVotes;     // Quadratic votes in favor
        uint256 againstVotes; // Quadratic votes against
        bool executed;
        bool canceled;
    }

    // -----------------------------------------------------------------------
    //  State
    // -----------------------------------------------------------------------

    IERC20 public immutable governanceToken;

    /// @dev 1 whole token in raw units (e.g. 1e18 for 18-decimal tokens).
    ///      Avoids the #1 decimal bug per ethskills/security.
    uint256 public immutable tokenUnit;

    uint256 public proposalCount;
    mapping(uint256 => Proposal) internal _proposals;

    /// proposalId => voter => tokens locked for this vote
    mapping(uint256 => mapping(address => uint256)) public tokensLocked;

    /// proposalId => voter => quadratic votes cast
    mapping(uint256 => mapping(address => uint256)) public votesCast;

    /// proposalId => voter => true = voted FOR, false = voted AGAINST
    mapping(uint256 => mapping(address => bool)) public voteDirection;

    /// proposalId => voter => whether they have voted
    mapping(uint256 => mapping(address => bool)) public hasVoted;

    /// Minimum token balance required to create a proposal
    uint256 public proposalThreshold;

    /// Minimum total quadratic votes required for a result to be valid
    uint256 public quorum;

    // -----------------------------------------------------------------------
    //  Events — designed for TheGraph indexing (requirement 7)
    // -----------------------------------------------------------------------

    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed proposer,
        string description,
        address target,
        uint256 value,
        uint256 startTime,
        uint256 endTime
    );

    event VoteCast(
        uint256 indexed proposalId,
        address indexed voter,
        bool support,
        uint256 votes,
        uint256 tokensCost,
        uint256 newForVotes,
        uint256 newAgainstVotes
    );

    event ProposalExecuted(uint256 indexed proposalId, address indexed executor);
    event ProposalCanceled(uint256 indexed proposalId, address indexed canceler);
    event TokensReclaimed(uint256 indexed proposalId, address indexed voter, uint256 amount);

    // -----------------------------------------------------------------------
    //  Constructor
    // -----------------------------------------------------------------------

    /// @param _governanceToken  ERC-20 token used for voting power
    /// @param _proposalThreshold  Min tokens a proposer must hold (18 dec)
    /// @param _quorum  Min total quadratic votes for a valid result
    constructor(
        address _governanceToken,
        uint256 _proposalThreshold,
        uint256 _quorum
    ) {
        require(_governanceToken != address(0), "Zero token address");
        governanceToken = IERC20(_governanceToken);
        tokenUnit = 10 ** IERC20Metadata(_governanceToken).decimals();
        proposalThreshold = _proposalThreshold;
        quorum = _quorum;
    }

    // -----------------------------------------------------------------------
    //  Proposal lifecycle
    // -----------------------------------------------------------------------

    /// @notice Create a proposal.
    /// @dev Timing uses Unix timestamps — pass the real-world date/time as
    ///      seconds since 1970-01-01 00:00 UTC.
    ///      Example: February 20 2026 15:00 UTC = 1771599600
    /// @param description  Human-readable proposal description
    /// @param target       Contract address to call if proposal passes (address(0) for no-op)
    /// @param callData     ABI-encoded function call for the target
    /// @param value        ETH (in wei) to send with the call
    /// @param startTime    Unix timestamp when voting opens
    /// @param endTime      Unix timestamp when voting closes
    /// @return proposalId  The new proposal's ID
    function createProposal(
        string calldata description,
        address target,
        bytes calldata callData,
        uint256 value,
        uint256 startTime,
        uint256 endTime
    ) external returns (uint256 proposalId) {
        require(
            governanceToken.balanceOf(msg.sender) >= proposalThreshold,
            "Below proposal threshold"
        );
        require(bytes(description).length > 0, "Empty description");
        require(startTime >= block.timestamp, "Start must be in the future");
        require(endTime > startTime, "End must be after start");
        require(endTime - startTime >= 1 hours, "Min 1 hour voting period");

        proposalCount++;
        proposalId = proposalCount;

        Proposal storage p = _proposals[proposalId];
        p.id = proposalId;
        p.proposer = msg.sender;
        p.description = description;
        p.target = target;
        p.callData = callData;
        p.value = value;
        p.startTime = startTime;
        p.endTime = endTime;

        emit ProposalCreated(
            proposalId,
            msg.sender,
            description,
            target,
            value,
            startTime,
            endTime
        );
    }

    /// @notice Cast quadratic votes on a proposal.
    /// @dev Cost = numVotes^2 governance tokens, transferred to this contract.
    ///      Tokens are returned via reclaimTokens() after voting ends.
    /// @param proposalId  Proposal to vote on
    /// @param support     true = FOR, false = AGAINST
    /// @param numVotes    Number of quadratic votes to cast (cost = numVotes^2 tokens)
    function vote(
        uint256 proposalId,
        bool support,
        uint256 numVotes
    ) external nonReentrant {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        require(!p.canceled, "Proposal canceled");
        require(block.timestamp >= p.startTime, "Voting not started");
        require(block.timestamp < p.endTime, "Voting ended");
        require(!hasVoted[proposalId][msg.sender], "Already voted");
        require(numVotes > 0, "Must cast at least 1 vote");

        uint256 tokensCost = numVotes * numVotes * tokenUnit;
        require(
            governanceToken.balanceOf(msg.sender) >= tokensCost,
            "Insufficient tokens for vote cost"
        );

        // Effects (CEI pattern from ethskills/security)
        hasVoted[proposalId][msg.sender] = true;
        votesCast[proposalId][msg.sender] = numVotes;
        voteDirection[proposalId][msg.sender] = support;
        tokensLocked[proposalId][msg.sender] = tokensCost;

        if (support) {
            p.forVotes += numVotes;
        } else {
            p.againstVotes += numVotes;
        }

        // Interaction last (CEI)
        governanceToken.safeTransferFrom(msg.sender, address(this), tokensCost);

        emit VoteCast(
            proposalId,
            msg.sender,
            support,
            numVotes,
            tokensCost,
            p.forVotes,
            p.againstVotes
        );
    }

    /// @notice Execute a succeeded proposal. Anyone can call this once voting
    ///         ends and the proposal passed — enabling autonomous execution.
    /// @param proposalId  Proposal to execute
    function executeProposal(uint256 proposalId) external nonReentrant {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        require(block.timestamp >= p.endTime, "Voting not ended");
        require(!p.executed, "Already executed");
        require(!p.canceled, "Proposal canceled");

        ProposalState state = _calculateState(p);
        require(state == ProposalState.Succeeded, "Proposal did not pass");

        p.executed = true;

        if (p.target != address(0)) {
            (bool success, bytes memory returnData) =
                p.target.call{value: p.value}(p.callData);
            require(success, string(abi.encodePacked("Execution failed: ", returnData)));
        }

        emit ProposalExecuted(proposalId, msg.sender);
    }

    /// @notice Cancel a proposal. Only the original proposer can cancel.
    /// @param proposalId  Proposal to cancel
    function cancelProposal(uint256 proposalId) external {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        require(msg.sender == p.proposer, "Only proposer can cancel");
        require(!p.executed, "Already executed");
        require(!p.canceled, "Already canceled");

        p.canceled = true;

        emit ProposalCanceled(proposalId, msg.sender);
    }

    /// @notice Reclaim tokens locked during voting. Available after the vote
    ///         ends or if the proposal was canceled.
    /// @param proposalId  Proposal whose tokens to reclaim
    function reclaimTokens(uint256 proposalId) external nonReentrant {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        require(
            block.timestamp >= p.endTime || p.canceled,
            "Voting not ended and not canceled"
        );

        uint256 amount = tokensLocked[proposalId][msg.sender];
        require(amount > 0, "No tokens to reclaim");

        // Effect before interaction (CEI)
        tokensLocked[proposalId][msg.sender] = 0;

        governanceToken.safeTransfer(msg.sender, amount);

        emit TokensReclaimed(proposalId, msg.sender, amount);
    }

    // -----------------------------------------------------------------------
    //  View functions
    // -----------------------------------------------------------------------

    /// @notice Get the current state of a proposal.
    function getProposalState(uint256 proposalId) external view returns (ProposalState) {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        return _calculateState(p);
    }

    /// @notice Calculate the winner of a completed proposal.
    /// @return result        "For", "Against", "Tie", or "No quorum"
    /// @return forVotes      Total quadratic votes FOR
    /// @return againstVotes  Total quadratic votes AGAINST
    /// @return totalVotes    forVotes + againstVotes
    /// @return quorumReached Whether totalVotes >= quorum
    function getProposalWinner(uint256 proposalId)
        external
        view
        returns (
            string memory result,
            uint256 forVotes,
            uint256 againstVotes,
            uint256 totalVotes,
            bool quorumReached
        )
    {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        require(block.timestamp >= p.endTime, "Voting not ended");

        forVotes = p.forVotes;
        againstVotes = p.againstVotes;
        totalVotes = forVotes + againstVotes;
        quorumReached = totalVotes >= quorum;

        if (!quorumReached) {
            result = "No quorum";
        } else if (forVotes > againstVotes) {
            result = "For";
        } else if (againstVotes > forVotes) {
            result = "Against";
        } else {
            result = "Tie";
        }
    }

    /// @notice Get all fields of a proposal.
    function getProposal(uint256 proposalId)
        external
        view
        returns (
            address proposer,
            string memory description,
            address target,
            uint256 value,
            uint256 startTime,
            uint256 endTime,
            uint256 forVotes,
            uint256 againstVotes,
            bool executed,
            bool canceled
        )
    {
        Proposal storage p = _proposals[proposalId];
        require(p.id != 0, "Proposal does not exist");
        return (
            p.proposer,
            p.description,
            p.target,
            p.value,
            p.startTime,
            p.endTime,
            p.forVotes,
            p.againstVotes,
            p.executed,
            p.canceled
        );
    }

    /// @notice Get how a specific voter voted on a proposal.
    function getVoterInfo(uint256 proposalId, address voter)
        external
        view
        returns (
            bool voted,
            bool support,
            uint256 votes,
            uint256 tokensSpent
        )
    {
        voted = hasVoted[proposalId][voter];
        support = voteDirection[proposalId][voter];
        votes = votesCast[proposalId][voter];
        tokensSpent = tokensLocked[proposalId][voter];
    }

    // -----------------------------------------------------------------------
    //  Internals
    // -----------------------------------------------------------------------

    function _calculateState(Proposal storage p) internal view returns (ProposalState) {
        if (p.canceled) return ProposalState.Canceled;
        if (p.executed) return ProposalState.Executed;
        if (block.timestamp < p.startTime) return ProposalState.Pending;
        if (block.timestamp < p.endTime) return ProposalState.Active;

        // Voting has ended — check outcome
        uint256 total = p.forVotes + p.againstVotes;
        if (total >= quorum && p.forVotes > p.againstVotes) {
            return ProposalState.Succeeded;
        }
        return ProposalState.Defeated;
    }

    /// @notice Allow the DAO to receive ETH (needed for proposal execution).
    receive() external payable {}
}
