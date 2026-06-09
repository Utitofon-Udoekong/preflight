// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title PreflightCore
 * @dev ERC-8004-style agent identity + on-chain verdict ledger for Safe treasury preflight checks.
 * Verdicts are advisory in MVP — the agent wallet logs APPROVE / DENY / FLAG for audit and reputation.
 */
contract PreflightCore is ERC721URIStorage, Ownable {
    uint256 private _nextTokenId;

    enum Verdict {
        APPROVE,
        DENY,
        FLAG
    }

    struct AgentStats {
        uint256 totalVerdicts;
        uint256 approveCount;
        uint256 denyCount;
        uint256 flagCount;
        uint256 lastUpdated;
        uint256 reputationScore; // 1-100
    }

    struct VerdictRecord {
        uint256 timestamp;
        address safeAddress;
        bytes32 txHash;
        Verdict verdict;
        uint256 ruleFlags; // bitmask of triggered preflight rules
        bytes32 reasoningHash;
    }

    mapping(uint256 => AgentStats) public agentStats;
    mapping(uint256 => address) public agentWallets;
    mapping(address => uint256) public walletToTokenId;
    mapping(uint256 => VerdictRecord[]) private _verdicts;

    event AgentMinted(
        uint256 indexed tokenId,
        address indexed owner,
        address indexed agentWallet,
        string tokenURI
    );
    event VerdictLogged(
        uint256 indexed tokenId,
        address indexed safeAddress,
        bytes32 indexed txHash,
        Verdict verdict,
        uint256 ruleFlags,
        bytes32 reasoningHash,
        uint256 timestamp
    );

    modifier onlyAgent(uint256 tokenId) {
        require(
            msg.sender == agentWallets[tokenId] || msg.sender == ownerOf(tokenId),
            "PreflightCore: not authorized agent"
        );
        _;
    }

    constructor(address initialOwner) ERC721("Preflight Agent", "PREFLIGHT") Ownable(initialOwner) {}

    function mintAgentNFT(
        address to,
        address agentWallet,
        string memory tokenURI
    ) external onlyOwner returns (uint256) {
        require(agentWallet != address(0), "PreflightCore: invalid agent wallet");
        require(
            walletToTokenId[agentWallet] == 0,
            "PreflightCore: wallet already registered"
        );

        uint256 tokenId = _nextTokenId + 1;
        _nextTokenId = tokenId;

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, tokenURI);

        agentWallets[tokenId] = agentWallet;
        walletToTokenId[agentWallet] = tokenId;

        agentStats[tokenId] = AgentStats({
            totalVerdicts: 0,
            approveCount: 0,
            denyCount: 0,
            flagCount: 0,
            lastUpdated: block.timestamp,
            reputationScore: 50
        });

        emit AgentMinted(tokenId, to, agentWallet, tokenURI);
        return tokenId;
    }

    /**
     * @param ruleFlags Bitmask — rule bit i set means rule id (i+1) triggered (violation or flag).
     * @param reasoningHash keccak256 of IPFS URI or JSON reasoning payload.
     */
    function logVerdict(
        uint256 tokenId,
        address safeAddress,
        bytes32 txHash,
        Verdict verdict,
        uint256 ruleFlags,
        bytes32 reasoningHash
    ) external onlyAgent(tokenId) {
        require(safeAddress != address(0), "PreflightCore: invalid safe");
        require(txHash != bytes32(0), "PreflightCore: invalid tx hash");

        _verdicts[tokenId].push(
            VerdictRecord({
                timestamp: block.timestamp,
                safeAddress: safeAddress,
                txHash: txHash,
                verdict: verdict,
                ruleFlags: ruleFlags,
                reasoningHash: reasoningHash
            })
        );

        AgentStats storage stats = agentStats[tokenId];
        stats.totalVerdicts += 1;
        if (verdict == Verdict.APPROVE) stats.approveCount += 1;
        else if (verdict == Verdict.DENY) stats.denyCount += 1;
        else stats.flagCount += 1;
        stats.lastUpdated = block.timestamp;

        if (verdict == Verdict.APPROVE && ruleFlags == 0) {
            if (stats.reputationScore < 100) stats.reputationScore += 1;
        } else if (verdict == Verdict.DENY) {
            if (stats.reputationScore > 1) stats.reputationScore -= 1;
        }

        emit VerdictLogged(
            tokenId,
            safeAddress,
            txHash,
            verdict,
            ruleFlags,
            reasoningHash,
            block.timestamp
        );
    }

    function getVerdictHistory(uint256 tokenId) external view returns (VerdictRecord[] memory) {
        _requireOwned(tokenId);
        return _verdicts[tokenId];
    }

    function getLatestVerdict(uint256 tokenId) external view returns (VerdictRecord memory) {
        _requireOwned(tokenId);
        require(_verdicts[tokenId].length > 0, "PreflightCore: no verdicts");
        return _verdicts[tokenId][_verdicts[tokenId].length - 1];
    }
}
