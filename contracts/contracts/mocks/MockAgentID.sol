// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Test stand-in for the SPACE ID Agent ID contract.
contract MockAgentID {
    mapping(address => uint256) public balanceOf;

    function mint(address to) external {
        balanceOf[to] = 1;
    }
}
