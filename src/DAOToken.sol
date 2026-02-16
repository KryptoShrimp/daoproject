// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title DAOToken
/// @notice ERC-20 governance token for the Quadratic Voting DAO.
/// @dev Owner can mint new tokens. Token holders can vote in the DAO
///      by locking tokens (cost = votes^2 per quadratic voting rules).
contract DAOToken is ERC20, Ownable {
    /// @param name_    Token name (e.g. "DAO Governance Token")
    /// @param symbol_  Token symbol (e.g. "DGOV")
    /// @param initialSupply  Tokens minted to the deployer (18 decimals)
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 initialSupply
    ) ERC20(name_, symbol_) Ownable(msg.sender) {
        _mint(msg.sender, initialSupply);
    }

    /// @notice Mint new tokens. Only callable by the contract owner.
    /// @param to        Recipient address
    /// @param amount    Amount of tokens (18 decimals)
    function mint(address to, uint256 amount) external onlyOwner {
        require(to != address(0), "Mint to zero address");
        _mint(to, amount);
    }
}
