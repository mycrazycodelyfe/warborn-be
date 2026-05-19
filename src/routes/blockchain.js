const express = require("express");
const {
  getWarBalance,
  checkWarHolding,
  checkFreeMintEligibility,
  getNFTBalance,
  getNFTBalanceBatch,
} = require("../services/blockchainService");
const { nftContract, warTokenContract, ethers, provider } = require("../config/blockchain");
const { pool } = require("../config/database");
const { normalizeAddress } = require("../utils/helpers");
const config = require("../config");

const router = express.Router();

/**
 * GET /api/blockchain/network-info
 * Get blockchain network configuration
 */
router.get("/network-info", async (req, res) => {
  try {
    const network = await provider.getNetwork();
    
    res.json({
      network: config.networkType,
      chainId: Number(network.chainId),
      nftContractAddress: config.nftContractAddress,
      warTokenAddress: config.warTokenAddress,
      treasuryAddress: config.treasuryWalletAddress,
      bettingWallet: config.betting.walletAddress,
    });
  } catch (error) {
    console.error("Get network info error:", error);
    res.status(500).json({ error: "Failed to get network info" });
  }
});

/**
 * GET /api/blockchain/war-balance/:address
 * Get $WAR token balance for an address
 */
router.get("/war-balance/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);

    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    const balance = await getWarBalance(address);

    res.json({
      address,
      balance: balance.formatted,
      raw: balance.raw,
      decimals: balance.decimals,
    });
  } catch (error) {
    console.error("Get WAR balance error:", error);
    res.status(500).json({ error: "Failed to get balance" });
  }
});

/**
 * GET /api/blockchain/war-holding/:address
 * Check if address holds enough $WAR for free mint
 */
router.get("/war-holding/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);

    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    const holding = await checkWarHolding(address);

    res.json({
      address,
      ...holding,
    });
  } catch (error) {
    console.error("Check WAR holding error:", error);
    res.status(500).json({ error: "Failed to check holding" });
  }
});

/**
 * GET /api/blockchain/free-mint-eligibility
 * Check if current user is eligible for free mint
 */
router.get("/free-mint-eligibility", async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const eligibility = await checkFreeMintEligibility(
      req.user.id,
      req.user.wallet_address
    );

    res.json(eligibility);
  } catch (error) {
    console.error("Check eligibility error:", error);
    res.status(500).json({ error: "Failed to check eligibility" });
  }
});

/**
 * GET /api/blockchain/nft-balance/:cardId
 * Get user's NFT balance for a specific card
 */
router.get("/nft-balance/:cardId", async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const cardId = parseInt(req.params.cardId, 10);
    const address = req.user.wallet_address;

    const balance = await getNFTBalance(address, cardId);

    res.json({
      cardId,
      balance,
      address,
    });
  } catch (error) {
    console.error("Get NFT balance error:", error);
    res.status(500).json({ error: "Failed to get NFT balance" });
  }
});

/**
 * POST /api/blockchain/nft-balances
 * Get user's NFT balances for multiple cards
 */
router.post("/nft-balances", async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const { cardIds } = req.body;

    if (!Array.isArray(cardIds) || cardIds.length === 0) {
      return res.status(400).json({ error: "cardIds must be a non-empty array" });
    }

    const address = req.user.wallet_address;
    const balances = await getNFTBalanceBatch(address, cardIds);

    res.json({
      address,
      balances,
    });
  } catch (error) {
    console.error("Get NFT balances error:", error);
    res.status(500).json({ error: "Failed to get NFT balances" });
  }
});

/**
 * GET /api/blockchain/card-info/:cardId
 * Get on-chain card information
 */
router.get("/card-info/:cardId", async (req, res) => {
  try {
    const cardId = parseInt(req.params.cardId, 10);

    if (!nftContract) {
      return res.status(500).json({ error: "NFT contract not configured" });
    }

    const info = await nftContract.getCardInfo(cardId);

    res.json({
      cardId,
      rarity: Number(info[0]),
      currentSupply: info[1].toString(),
      maxSupplyPerCardId: info[2].toString(),
      totalMintedForRarity: info[3].toString(),
      maxTotalSupplyForRarity: info[4].toString(),
      tokenUri: info[5],
    });
  } catch (error) {
    console.error("Get card info error:", error);
    res.status(500).json({ error: "Failed to get card info" });
  }
});

/**
 * GET /api/blockchain/rarity-supply/:rarity
 * Get supply info for a rarity level (0-3)
 */
router.get("/rarity-supply/:rarity", async (req, res) => {
  try {
    const rarity = parseInt(req.params.rarity, 10);

    if (rarity < 0 || rarity > 3) {
      return res.status(400).json({ error: "Rarity must be 0-3" });
    }

    if (!nftContract) {
      return res.status(500).json({ error: "NFT contract not configured" });
    }

    const info = await nftContract.getRaritySupplyInfo(rarity);

    const rarityNames = ["common", "uncommon", "rare", "legendary"];

    res.json({
      rarity,
      rarityName: rarityNames[rarity],
      totalMinted: info[0].toString(),
      maxTotalSupply: info[1].toString(),
    });
  } catch (error) {
    console.error("Get rarity supply error:", error);
    res.status(500).json({ error: "Failed to get rarity supply" });
  }
});

/**
 * GET /api/blockchain/token-info
 * Get $WAR token information
 */
router.get("/token-info", async (req, res) => {
  try {
    if (!warTokenContract) {
      return res.status(500).json({ error: "WAR token contract not configured" });
    }

    const [name, symbol, decimals, totalSupply] = await Promise.all([
      warTokenContract.name(),
      warTokenContract.symbol(),
      warTokenContract.decimals(),
      warTokenContract.totalSupply(),
    ]);

    res.json({
      name,
      symbol,
      decimals: Number(decimals),
      totalSupply: ethers.formatUnits(totalSupply, decimals),
      totalSupplyRaw: totalSupply.toString(),
    });
  } catch (error) {
    console.error("Get token info error:", error);
    res.status(500).json({ error: "Failed to get token info" });
  }
});

/**
 * GET /api/blockchain/user-inventory
 * Get user's complete NFT inventory from database
 */
router.get("/user-inventory", async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const [nfts] = await pool.execute(
      `SELECT un.*, c.name, c.rarity, c.attack_power, c.defense_power, 
              c.special_ability, c.image_url, c.metadata_uri
       FROM user_nfts un
       JOIN cards c ON un.card_id = c.card_id
       WHERE un.user_id = ? AND un.quantity > 0
       ORDER BY c.rarity DESC, c.name ASC`,
      [req.user.id]
    );

    res.json({
      inventory: nfts,
      totalCards: nfts.reduce((sum, nft) => sum + nft.quantity, 0),
    });
  } catch (error) {
    console.error("Get user inventory error:", error);
    res.status(500).json({ error: "Failed to get inventory" });
  }
});

module.exports = router;
