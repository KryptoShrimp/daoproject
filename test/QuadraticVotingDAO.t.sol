// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {QuadraticVotingDAO} from "../src/QuadraticVotingDAO.sol";
import {DAOToken} from "../src/DAOToken.sol";

contract QuadraticVotingDAOTest is Test {
    QuadraticVotingDAO public dao;
    DAOToken public token;

    address public deployer = address(1);
    address public alice = address(2);
    address public bob = address(3);
    address public carol = address(4);

    uint256 public constant INITIAL_SUPPLY = 1_000_000 ether;
    uint256 public constant PROPOSAL_THRESHOLD = 100 ether;
    uint256 public constant QUORUM = 5;

    function setUp() public {
        vm.startPrank(deployer);

        token = new DAOToken("DAO Gov Token", "DGOV", INITIAL_SUPPLY);
        dao = new QuadraticVotingDAO(
            address(token),
            PROPOSAL_THRESHOLD,
            QUORUM
        );

        // Distribute tokens: each member gets 10_000 tokens
        token.transfer(alice, 10_000 ether);
        token.transfer(bob, 10_000 ether);
        token.transfer(carol, 10_000 ether);

        vm.stopPrank();
    }

    // ---------------------------------------------------------------
    //  Helper: create a standard proposal
    // ---------------------------------------------------------------

    function _createStandardProposal() internal returns (uint256) {
        uint256 start = block.timestamp + 1 hours;
        uint256 end = start + 1 days;

        vm.prank(alice);
        return dao.createProposal(
            "Fund community garden",
            address(0),
            "",
            0,
            start,
            end
        );
    }

    // ---------------------------------------------------------------
    //  Requirement 2 & 3: ERC-20 token tracking & proposal creation
    // ---------------------------------------------------------------

    function test_CreateProposal() public {
        uint256 id = _createStandardProposal();
        assertEq(id, 1);
        assertEq(dao.proposalCount(), 1);

        (
            address proposer,
            string memory desc,
            ,
            ,
            uint256 startTime,
            uint256 endTime,
            uint256 forVotes,
            uint256 againstVotes,
            bool executed,
            bool canceled
        ) = dao.getProposal(id);

        assertEq(proposer, alice);
        assertEq(desc, "Fund community garden");
        assertEq(startTime, block.timestamp + 1 hours);
        assertEq(endTime, block.timestamp + 1 hours + 1 days);
        assertEq(forVotes, 0);
        assertEq(againstVotes, 0);
        assertFalse(executed);
        assertFalse(canceled);
    }

    function test_RevertCreateProposal_BelowThreshold() public {
        address nobody = address(99);
        vm.prank(nobody);
        vm.expectRevert("Below proposal threshold");
        dao.createProposal("x", address(0), "", 0, block.timestamp + 1 hours, block.timestamp + 2 hours);
    }

    function test_RevertCreateProposal_EmptyDescription() public {
        vm.prank(alice);
        vm.expectRevert("Empty description");
        dao.createProposal("", address(0), "", 0, block.timestamp + 1 hours, block.timestamp + 2 hours);
    }

    function test_RevertCreateProposal_StartInPast() public {
        vm.prank(alice);
        vm.expectRevert("Start must be in the future");
        dao.createProposal("x", address(0), "", 0, block.timestamp - 1, block.timestamp + 2 hours);
    }

    function test_RevertCreateProposal_EndBeforeStart() public {
        vm.prank(alice);
        vm.expectRevert("End must be after start");
        dao.createProposal("x", address(0), "", 0, block.timestamp + 2 hours, block.timestamp + 1 hours);
    }

    function test_RevertCreateProposal_TooShort() public {
        vm.prank(alice);
        vm.expectRevert("Min 1 hour voting period");
        dao.createProposal("x", address(0), "", 0, block.timestamp + 1 hours, block.timestamp + 1 hours + 30 minutes);
    }

    // ---------------------------------------------------------------
    //  Requirement 1 & 4: Quadratic voting
    // ---------------------------------------------------------------

    function test_VoteQuadraticCost() public {
        uint256 id = _createStandardProposal();

        // Warp to voting period
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Alice votes 3 votes FOR → costs 9 tokens
        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        assertEq(dao.tokensLocked(id, alice), 9 ether); // 3^2 = 9 tokens
        assertEq(dao.votesCast(id, alice), 3);
        assertTrue(dao.hasVoted(id, alice));

        // Bob votes 5 votes AGAINST → costs 25 tokens (5^2)
        vm.startPrank(bob);
        token.approve(address(dao), 25 ether);
        dao.vote(id, false, 5);
        vm.stopPrank();

        assertEq(dao.tokensLocked(id, bob), 25 ether); // 5^2 = 25 tokens
        assertEq(dao.votesCast(id, bob), 5);
    }

    function test_RevertVote_NotStarted() public {
        uint256 id = _createStandardProposal();

        vm.startPrank(alice);
        token.approve(address(dao), 1 ether);
        vm.expectRevert("Voting not started");
        dao.vote(id, true, 1);
        vm.stopPrank();
    }

    function test_RevertVote_Ended() public {
        uint256 id = _createStandardProposal();
        (, , , , , uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(endTime);

        vm.startPrank(alice);
        token.approve(address(dao), 1 ether);
        vm.expectRevert("Voting ended");
        dao.vote(id, true, 1);
        vm.stopPrank();
    }

    function test_RevertVote_DoubleVote() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 10 ether);
        dao.vote(id, true, 1);
        vm.expectRevert("Already voted");
        dao.vote(id, false, 1);
        vm.stopPrank();
    }

    function test_RevertVote_InsufficientTokens() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Alice has 10_000 tokens, try to cast 101 votes (cost = 10201 tokens)
        vm.startPrank(alice);
        token.approve(address(dao), 10_201 ether);
        vm.expectRevert("Insufficient tokens for vote cost");
        dao.vote(id, true, 101);
        vm.stopPrank();
    }

    function test_RevertVote_ZeroVotes() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        vm.expectRevert("Must cast at least 1 vote");
        dao.vote(id, true, 0);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------
    //  Requirement 6: Calculate winner
    // ---------------------------------------------------------------

    function test_WinnerFor() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Alice: 3 votes FOR (cost 9)
        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        // Bob: 2 votes AGAINST (cost 4)
        vm.startPrank(bob);
        token.approve(address(dao), 4 ether);
        dao.vote(id, false, 2);
        vm.stopPrank();

        vm.warp(endTime);

        (
            string memory result,
            uint256 forVotes,
            uint256 againstVotes,
            uint256 totalVotes,
            bool quorumReached
        ) = dao.getProposalWinner(id);

        assertEq(result, "For");
        assertEq(forVotes, 3);
        assertEq(againstVotes, 2);
        assertEq(totalVotes, 5);
        assertTrue(quorumReached);
    }

    function test_WinnerAgainst() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Alice: 2 votes FOR
        vm.startPrank(alice);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        // Bob: 5 votes AGAINST
        vm.startPrank(bob);
        token.approve(address(dao), 25 ether);
        dao.vote(id, false, 5);
        vm.stopPrank();

        vm.warp(endTime);

        (string memory result, , , , ) = dao.getProposalWinner(id);
        assertEq(result, "Against");
    }

    function test_WinnerNoQuorum() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Only 1 voter, 2 votes — quorum is 5
        vm.startPrank(alice);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        vm.warp(endTime);

        (string memory result, , , , bool quorumReached) = dao.getProposalWinner(id);
        assertEq(result, "No quorum");
        assertFalse(quorumReached);
    }

    function test_WinnerTie() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Alice: 3 FOR, Bob: 3 AGAINST
        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        vm.startPrank(bob);
        token.approve(address(dao), 9 ether);
        dao.vote(id, false, 3);
        vm.stopPrank();

        vm.warp(endTime);

        (string memory result, , , , ) = dao.getProposalWinner(id);
        assertEq(result, "Tie");
    }

    // ---------------------------------------------------------------
    //  Requirement 5: Autonomous execution
    // ---------------------------------------------------------------

    function test_ExecuteProposal() public {
        // Deploy a simple target contract
        DummyTarget target = new DummyTarget();

        uint256 start = block.timestamp + 1 hours;
        uint256 end = start + 1 days;

        vm.prank(alice);
        uint256 id = dao.createProposal(
            "Set value to 42",
            address(target),
            abi.encodeWithSignature("setValue(uint256)", 42),
            0,
            start,
            end
        );

        vm.warp(start);

        // Alice: 3 FOR, Bob: 2 FOR (total 5 votes, quorum met)
        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        vm.startPrank(bob);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        vm.warp(end);

        // Anyone can execute — autonomous!
        vm.prank(carol);
        dao.executeProposal(id);

        assertEq(target.value(), 42);

        // Verify state
        QuadraticVotingDAO.ProposalState state = dao.getProposalState(id);
        assertEq(uint256(state), uint256(QuadraticVotingDAO.ProposalState.Executed));
    }

    function test_RevertExecute_NotEnded() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.expectRevert("Voting not ended");
        dao.executeProposal(id);
    }

    function test_RevertExecute_Defeated() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        // Only 2 votes FOR — quorum not met
        vm.startPrank(alice);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        vm.warp(endTime);

        vm.expectRevert("Proposal did not pass");
        dao.executeProposal(id);
    }

    function test_RevertExecute_AlreadyExecuted() public {
        DummyTarget target = new DummyTarget();
        uint256 start = block.timestamp + 1 hours;
        uint256 end = start + 1 days;

        vm.prank(alice);
        uint256 id = dao.createProposal(
            "Set value",
            address(target),
            abi.encodeWithSignature("setValue(uint256)", 1),
            0,
            start,
            end
        );

        vm.warp(start);

        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        vm.startPrank(bob);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        vm.warp(end);
        dao.executeProposal(id);

        vm.expectRevert("Already executed");
        dao.executeProposal(id);
    }

    // ---------------------------------------------------------------
    //  Token reclamation
    // ---------------------------------------------------------------

    function test_ReclaimTokens() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        uint256 balBefore = token.balanceOf(alice);

        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        assertEq(token.balanceOf(alice), balBefore - 9 ether);

        vm.warp(endTime);

        vm.prank(alice);
        dao.reclaimTokens(id);

        assertEq(token.balanceOf(alice), balBefore);
        assertEq(dao.tokensLocked(id, alice), 0);
    }

    function test_ReclaimTokens_AfterCancel() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);

        // Alice cancels her own proposal
        dao.cancelProposal(id);
        vm.stopPrank();

        // Can reclaim immediately after cancel (no need to wait)
        vm.prank(alice);
        dao.reclaimTokens(id);
        assertEq(dao.tokensLocked(id, alice), 0);
    }

    function test_RevertReclaim_VotingActive() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        vm.prank(alice);
        vm.expectRevert("Voting not ended and not canceled");
        dao.reclaimTokens(id);
    }

    // ---------------------------------------------------------------
    //  Requirement 8: Proposal state lifecycle
    // ---------------------------------------------------------------

    function test_ProposalStateLifecycle() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);

        // Before start → Pending
        assertEq(
            uint256(dao.getProposalState(id)),
            uint256(QuadraticVotingDAO.ProposalState.Pending)
        );

        // During voting → Active
        vm.warp(startTime);
        assertEq(
            uint256(dao.getProposalState(id)),
            uint256(QuadraticVotingDAO.ProposalState.Active)
        );

        // After end with no votes → Defeated (no quorum)
        vm.warp(endTime);
        assertEq(
            uint256(dao.getProposalState(id)),
            uint256(QuadraticVotingDAO.ProposalState.Defeated)
        );
    }

    function test_CancelProposal() public {
        uint256 id = _createStandardProposal();

        vm.prank(alice);
        dao.cancelProposal(id);

        assertEq(
            uint256(dao.getProposalState(id)),
            uint256(QuadraticVotingDAO.ProposalState.Canceled)
        );
    }

    function test_RevertCancel_NotProposer() public {
        uint256 id = _createStandardProposal();

        vm.prank(bob);
        vm.expectRevert("Only proposer can cancel");
        dao.cancelProposal(id);
    }

    // ---------------------------------------------------------------
    //  Voter info
    // ---------------------------------------------------------------

    function test_GetVoterInfo() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 16 ether);
        dao.vote(id, true, 4);
        vm.stopPrank();

        (bool voted, bool support, uint256 votes, uint256 tokensSpent) =
            dao.getVoterInfo(id, alice);

        assertTrue(voted);
        assertTrue(support);
        assertEq(votes, 4);
        assertEq(tokensSpent, 16 ether);
    }

    // ---------------------------------------------------------------
    //  Quadratic cost edge cases
    // ---------------------------------------------------------------

    function test_SingleVoteCostsOneToken() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 1 ether);
        dao.vote(id, true, 1);
        vm.stopPrank();

        assertEq(dao.tokensLocked(id, alice), 1 ether);
    }

    function test_TenVotesCosts100Tokens() public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), 100 ether);
        dao.vote(id, true, 10);
        vm.stopPrank();

        assertEq(dao.tokensLocked(id, alice), 100 ether);
    }

    // ---------------------------------------------------------------
    //  Execute with ETH value
    // ---------------------------------------------------------------

    function test_ExecuteWithETH() public {
        DummyTarget target = new DummyTarget();
        uint256 start = block.timestamp + 1 hours;
        uint256 end = start + 1 days;

        vm.prank(alice);
        uint256 id = dao.createProposal(
            "Send 1 ETH to target",
            address(target),
            abi.encodeWithSignature("setValue(uint256)", 99),
            1 ether,
            start,
            end
        );

        // Fund DAO with ETH
        vm.deal(address(dao), 2 ether);

        vm.warp(start);

        vm.startPrank(alice);
        token.approve(address(dao), 9 ether);
        dao.vote(id, true, 3);
        vm.stopPrank();

        vm.startPrank(bob);
        token.approve(address(dao), 4 ether);
        dao.vote(id, true, 2);
        vm.stopPrank();

        vm.warp(end);
        dao.executeProposal(id);

        assertEq(target.value(), 99);
        assertEq(address(target).balance, 1 ether);
    }

    // ---------------------------------------------------------------
    //  Fuzz tests
    // ---------------------------------------------------------------

    function testFuzz_QuadraticCostIsCorrect(uint256 numVotes) public {
        numVotes = bound(numVotes, 1, 100);

        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        uint256 expectedCost = numVotes * numVotes * 1 ether;

        vm.startPrank(alice);
        token.approve(address(dao), expectedCost);
        dao.vote(id, true, numVotes);
        vm.stopPrank();

        assertEq(dao.tokensLocked(id, alice), expectedCost);
        assertEq(dao.votesCast(id, alice), numVotes);
    }

    function testFuzz_CannotVoteMoreThanBalance(uint256 numVotes) public {
        // Alice has 10_000 tokens. sqrt(10_000) = 100 votes max.
        numVotes = bound(numVotes, 101, 1000);

        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, , , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), type(uint256).max);
        vm.expectRevert("Insufficient tokens for vote cost");
        dao.vote(id, true, numVotes);
        vm.stopPrank();
    }

    function testFuzz_VotingPeriodEnforced(uint256 warpOffset) public {
        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);

        // Warp to random time AFTER voting ends
        warpOffset = bound(warpOffset, 0, 365 days);
        vm.warp(endTime + warpOffset);

        vm.startPrank(alice);
        token.approve(address(dao), 1 ether);
        vm.expectRevert("Voting ended");
        dao.vote(id, true, 1);
        vm.stopPrank();
    }

    function testFuzz_ReclaimReturnsExactCost(uint256 numVotes) public {
        numVotes = bound(numVotes, 1, 100);

        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        uint256 balBefore = token.balanceOf(alice);
        uint256 expectedCost = numVotes * numVotes * 1 ether;

        vm.startPrank(alice);
        token.approve(address(dao), expectedCost);
        dao.vote(id, true, numVotes);
        vm.stopPrank();

        assertEq(token.balanceOf(alice), balBefore - expectedCost);

        vm.warp(endTime);

        vm.prank(alice);
        dao.reclaimTokens(id);

        assertEq(token.balanceOf(alice), balBefore);
    }

    function testFuzz_ProposalTimingValidation(uint256 duration) public {
        // Any duration under 1 hour should revert
        duration = bound(duration, 0, 3599);

        uint256 start = block.timestamp + 1 hours;
        uint256 end = start + duration;

        vm.prank(alice);
        vm.expectRevert();
        dao.createProposal("x", address(0), "", 0, start, end);
    }

    function testFuzz_MultipleVotersTallyCorrect(
        uint256 aliceVotes,
        uint256 bobVotes,
        bool aliceSupport,
        bool bobSupport
    ) public {
        aliceVotes = bound(aliceVotes, 1, 50);
        bobVotes = bound(bobVotes, 1, 50);

        uint256 id = _createStandardProposal();
        (, , , , uint256 startTime, uint256 endTime, , , , ) = dao.getProposal(id);
        vm.warp(startTime);

        vm.startPrank(alice);
        token.approve(address(dao), aliceVotes * aliceVotes * 1 ether);
        dao.vote(id, aliceSupport, aliceVotes);
        vm.stopPrank();

        vm.startPrank(bob);
        token.approve(address(dao), bobVotes * bobVotes * 1 ether);
        dao.vote(id, bobSupport, bobVotes);
        vm.stopPrank();

        (, , , , , , uint256 forVotes, uint256 againstVotes, , ) = dao.getProposal(id);

        uint256 expectedFor = (aliceSupport ? aliceVotes : 0) + (bobSupport ? bobVotes : 0);
        uint256 expectedAgainst = (aliceSupport ? 0 : aliceVotes) + (bobSupport ? 0 : bobVotes);

        assertEq(forVotes, expectedFor);
        assertEq(againstVotes, expectedAgainst);
    }
}

/// @dev Simple target contract for testing proposal execution
contract DummyTarget {
    uint256 public value;

    function setValue(uint256 _value) external payable {
        value = _value;
    }

    receive() external payable {}
}
