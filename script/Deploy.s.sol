// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {DAOToken} from "../src/DAOToken.sol";
import {QuadraticVotingDAO} from "../src/QuadraticVotingDAO.sol";

contract DeployDAO is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy governance token — 1 million supply
        DAOToken token = new DAOToken(
            "DAO Governance Token",
            "DGOV",
            1_000_000 ether
        );
        console.log("DAOToken deployed at:", address(token));

        // 2. Deploy DAO
        //    - proposalThreshold: 100 tokens to create a proposal
        //    - quorum: 10 quadratic votes minimum
        QuadraticVotingDAO dao = new QuadraticVotingDAO(
            address(token),
            100 ether,
            10
        );
        console.log("QuadraticVotingDAO deployed at:", address(dao));

        vm.stopBroadcast();
    }
}
