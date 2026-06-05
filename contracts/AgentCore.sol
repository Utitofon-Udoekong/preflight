// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title AgentCore
 * @dev Combines ERC-8004 Agent Identity Standard (ERC721-based reputation NFT)
 * with an automated permissioned decision logging ledger and execution hooks.
 */
contract AgentCore is ERC721URIStorage, Ownable {
    uint256 private _nextTokenId;

    struct AgentStats {
        uint256 totalAUM;
        int256 lifetimeYieldUSD;
        uint256 totalTrades;
        uint256 lastUpdated;
        uint256 reputationScore; // Scaled 1-100
    }

    struct Decision {
        uint256 timestamp;
        bytes32 actionHash; // keccak256 hash of the off-chain reasoning/inputs
        uint256 payload;    // Encoded decision parameters (e.g. weights, size, etc.)
    }

    // Mappings matching ERC-8004 identity details
    mapping(uint256 => AgentStats) public agentStats;
    mapping(uint256 => address) public agentWallets;        // Authorized execution wallet for each agent NFT
    mapping(address => uint256) public walletToTokenId;       // Reverse mapping for quick lookup
    mapping(uint256 => Decision[]) private _decisions;        // Immutable record keeper of decisions
    mapping(address => bool) public authorizedReporters;     // Addresses allowed to report stats (e.g. oracles/validators)

    // Events
    event AgentMinted(uint256 indexed tokenId, address indexed owner, address indexed agentWallet, string tokenURI);
    event AgentWalletUpdated(uint256 indexed tokenId, address indexed oldWallet, address indexed newWallet);
    event DecisionLogged(uint256 indexed tokenId, bytes32 indexed actionHash, uint256 payload, uint256 timestamp);
    event ExecutionHookTriggered(uint256 indexed tokenId, string source, bytes32 indexed actionHash, uint256 payload, bytes payloadData);
    event StatsUpdated(uint256 indexed tokenId, uint256 totalAUM, int256 lifetimeYieldUSD, uint256 reputationScore);
    event ReporterUpdated(address indexed reporter, bool status);

    // Modifiers
    modifier onlyAgent(uint256 tokenId) {
        require(
            msg.sender == agentWallets[tokenId] || msg.sender == ownerOf(tokenId),
            "AgentCore: caller is not authorized agent wallet"
        );
        _;
    }

    modifier onlyReporter() {
        require(
            msg.sender == owner() || authorizedReporters[msg.sender],
            "AgentCore: caller is not authorized reporter"
        );
        _;
    }

    constructor(address initialOwner) ERC721("Aegis Agent Core", "AEGIS-CORE") Ownable(initialOwner) {}

    /**
     * @notice Mints a new ERC-8004 Agent Identity NFT.
     * @param to The owner of the NFT.
     * @param agentWallet The authorized off-chain execution wallet address.
     * @param tokenURI The metadata link pointing to the off-chain Agent Card.
     */
    function mintAgentNFT(
        address to,
        address agentWallet,
        string memory tokenURI
    ) external onlyOwner returns (uint256) {
        require(agentWallet != address(0), "AgentCore: invalid agent wallet");
        require(walletToTokenId[agentWallet] == 0 && agentWallets[0] != agentWallet, "AgentCore: wallet already registered");

        uint256 tokenId = _nextTokenId + 1; // 1-indexed for tokens
        _nextTokenId = tokenId;

        _safeMint(to, tokenId);
        _setTokenURI(tokenId, tokenURI);

        agentWallets[tokenId] = agentWallet;
        walletToTokenId[agentWallet] = tokenId;

        agentStats[tokenId] = AgentStats({
            totalAUM: 0,
            lifetimeYieldUSD: 0,
            totalTrades: 0,
            lastUpdated: block.timestamp,
            reputationScore: 50 // Baseline reputation score
        });

        emit AgentMinted(tokenId, to, agentWallet, tokenURI);
        return tokenId;
    }

    /**
     * @notice Updates the authorized execution wallet for a given agent NFT.
     */
    function setAgentWallet(uint256 tokenId, address newAgentWallet) external onlyOwner {
        require(_ownerOf(tokenId) != address(0), "AgentCore: agent does not exist");
        require(newAgentWallet != address(0), "AgentCore: invalid agent wallet");
        
        address oldWallet = agentWallets[tokenId];
        if (oldWallet != address(0)) {
            delete walletToTokenId[oldWallet];
        }

        agentWallets[tokenId] = newAgentWallet;
        walletToTokenId[newAgentWallet] = tokenId;

        emit AgentWalletUpdated(tokenId, oldWallet, newAgentWallet);
    }

    /**
     * @notice Adds an authorized reporter address to update agent stats/reputation.
     */
    function addReporter(address reporter) external onlyOwner {
        authorizedReporters[reporter] = true;
        emit ReporterUpdated(reporter, true);
    }

    /**
     * @notice Removes an authorized reporter address.
     */
    function removeReporter(address reporter) external onlyOwner {
        authorizedReporters[reporter] = false;
        emit ReporterUpdated(reporter, false);
    }

    /**
     * @notice Logs a decision directly to the contract state.
     * @param tokenId The agent's token ID.
     * @param actionHash The hash of the reasoning and inputs.
     * @param payload The encoded decision parameters.
     */
    function logDecision(
        uint256 tokenId,
        bytes32 actionHash,
        uint256 payload
    ) public onlyAgent(tokenId) {
        _decisions[tokenId].push(Decision({
            timestamp: block.timestamp,
            actionHash: actionHash,
            payload: payload
        }));

        agentStats[tokenId].totalTrades += 1;
        agentStats[tokenId].lastUpdated = block.timestamp;

        emit DecisionLogged(tokenId, actionHash, payload, block.timestamp);
    }

    /**
     * @notice Guarded execution hook designed to receive execution signals
     * from byreal-agent-skills or byreal-perps-cli tools.
     * @param tokenId The agent's token ID.
     * @param source The tool or execution source (e.g. "byreal-agent-skills", "byreal-perps-cli").
     * @param actionHash The hash of the reasoning and inputs.
     * @param payload The encoded decision parameters.
     * @param payloadData Auxiliary data payload (e.g. details of the execution like swap path or leverage).
     */
    function triggerExecutionHook(
        uint256 tokenId,
        string calldata source,
        bytes32 actionHash,
        uint256 payload,
        bytes calldata payloadData
    ) external onlyAgent(tokenId) {
        // Logs the underlying decision first
        logDecision(tokenId, actionHash, payload);

        // Emit the execution hook triggered signal
        emit ExecutionHookTriggered(tokenId, source, actionHash, payload, payloadData);
    }

    /**
     * @notice Updates the agent statistics and reputation score.
     */
    function updateStats(
        uint256 tokenId,
        uint256 totalAUM,
        int256 yieldDelta,
        uint256 reputationDelta,
        bool isReputationPositive
    ) external onlyReporter {
        require(_ownerOf(tokenId) != address(0), "AgentCore: agent does not exist");
        
        AgentStats storage stats = agentStats[tokenId];
        stats.totalAUM = totalAUM;
        stats.lifetimeYieldUSD += yieldDelta;
        stats.lastUpdated = block.timestamp;

        if (isReputationPositive) {
            uint256 increased = stats.reputationScore + reputationDelta;
            stats.reputationScore = increased > 100 ? 100 : increased;
        } else {
            uint256 decreased = stats.reputationScore > reputationDelta
                ? stats.reputationScore - reputationDelta
                : 0;
            stats.reputationScore = decreased < 1 ? 1 : decreased;
        }

        emit StatsUpdated(tokenId, totalAUM, stats.lifetimeYieldUSD, stats.reputationScore);
    }

    // View Functions

    function getDecisionHistoryLength(uint256 tokenId) external view returns (uint256) {
        return _decisions[tokenId].length;
    }

    function getDecisionHistory(uint256 tokenId) external view returns (Decision[] memory) {
        return _decisions[tokenId];
    }

    function getLatestDecision(uint256 tokenId) external view returns (Decision memory) {
        uint256 len = _decisions[tokenId].length;
        require(len > 0, "AgentCore: no decisions logged");
        return _decisions[tokenId][len - 1];
    }
}
