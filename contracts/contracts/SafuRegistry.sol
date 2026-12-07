// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @dev Minimal view of the SPACE ID Agent ID contract (non-transferable ERC-721).
interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

/// @title SafuRegistry
/// @notice On-chain memory for Agent SAFU. Every token safety check an agent runs
///         is logged here under the agent's Agent ID, and builds a public reputation
///         ("careful trader" badge) that any other dApp can read.
/// @dev Verdicts are produced off-chain by the SAFU API and signed with EIP-712.
///      The agent wallet itself submits the transaction, so `msg.sender` is always
///      the Agent ID holder. The signature stops agents from logging fake verdicts
///      to farm reputation.
contract SafuRegistry is EIP712, Ownable {
    enum Verdict {
        Green, // safe to proceed
        Yellow, // risky: owner must confirm
        Red // blocked: agent refuses
    }

    enum Badge {
        None,
        Rookie, // ran at least one check
        CarefulTrader, // 10+ distinct tokens checked, 1+ scam flagged
        Guardian // 50+ distinct tokens checked, 5+ scams flagged
    }

    struct Stats {
        uint32 checks; // every logged check
        uint32 uniqueTokens; // distinct tokens checked
        uint32 green;
        uint32 yellow;
        uint32 red; // scams flagged (counted once per token)
        uint64 firstCheckAt;
        uint64 lastCheckAt;
    }

    bytes32 public constant CHECK_TYPEHASH = keccak256(
        "Check(address agent,address token,uint8 verdict,uint8 riskScore,bytes32 reportHash,uint256 deadline)"
    );

    IAgentID public immutable agentId;
    address public signer;

    mapping(address agent => Stats) private _stats;
    mapping(address agent => mapping(address token => bool)) public hasChecked;
    mapping(address agent => mapping(address token => bool)) private _redCounted;
    mapping(bytes32 reportHash => bool) public reportUsed;

    event CheckLogged(
        address indexed agent,
        address indexed token,
        Verdict verdict,
        uint8 riskScore,
        bytes32 reportHash
    );
    event SignerUpdated(address indexed signer);

    error NotAgentIdHolder();
    error InvalidSignature();
    error SignatureExpired();
    error ReportAlreadyLogged();
    error ZeroAddress();

    constructor(address agentId_, address signer_, address owner_)
        EIP712("AgentSAFU", "1")
        Ownable(owner_)
    {
        if (agentId_ == address(0) || signer_ == address(0)) revert ZeroAddress();
        agentId = IAgentID(agentId_);
        signer = signer_;
        emit SignerUpdated(signer_);
    }

    /// @notice Log a SAFU check. Must be sent by the Agent ID holder the verdict was issued to.
    function logCheck(
        address token,
        Verdict verdict,
        uint8 riskScore,
        bytes32 reportHash,
        uint256 deadline,
        bytes calldata signature
    ) external {
        if (agentId.balanceOf(msg.sender) == 0) revert NotAgentIdHolder();
        if (block.timestamp > deadline) revert SignatureExpired();
        if (reportUsed[reportHash]) revert ReportAlreadyLogged();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(CHECK_TYPEHASH, msg.sender, token, uint8(verdict), riskScore, reportHash, deadline))
        );
        if (ECDSA.recover(digest, signature) != signer) revert InvalidSignature();

        reportUsed[reportHash] = true;

        Stats storage s = _stats[msg.sender];
        unchecked {
            s.checks++;
            if (!hasChecked[msg.sender][token]) {
                hasChecked[msg.sender][token] = true;
                s.uniqueTokens++;
            }
            if (verdict == Verdict.Green) {
                s.green++;
            } else if (verdict == Verdict.Yellow) {
                s.yellow++;
            } else if (!_redCounted[msg.sender][token]) {
                _redCounted[msg.sender][token] = true;
                s.red++;
            }
        }
        if (s.firstCheckAt == 0) s.firstCheckAt = uint64(block.timestamp);
        s.lastCheckAt = uint64(block.timestamp);

        emit CheckLogged(msg.sender, token, verdict, riskScore, reportHash);
    }

    /// @notice Public reputation of an agent. Readable by any dApp.
    function getReputation(address agent) external view returns (Stats memory stats, Badge badge) {
        stats = _stats[agent];
        badge = badgeOf(agent);
    }

    function badgeOf(address agent) public view returns (Badge) {
        Stats memory s = _stats[agent];
        if (s.uniqueTokens >= 50 && s.red >= 5) return Badge.Guardian;
        if (s.uniqueTokens >= 10 && s.red >= 1) return Badge.CarefulTrader;
        if (s.checks >= 1) return Badge.Rookie;
        return Badge.None;
    }

    /// @notice True if `agent` holds an Agent ID and has earned at least `minBadge`.
    /// @dev Convenience gate for other dApps ("only careful traders can borrow here").
    function isTrusted(address agent, Badge minBadge) external view returns (bool) {
        return agentId.balanceOf(agent) > 0 && badgeOf(agent) >= minBadge;
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    function setSigner(address signer_) external onlyOwner {
        if (signer_ == address(0)) revert ZeroAddress();
        signer = signer_;
        emit SignerUpdated(signer_);
    }
}
