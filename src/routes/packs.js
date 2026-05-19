const express = require("express");
const {
  openPack,
  claimFreePack,
  purchasePack,
  mintCard,
  batchMintCards,
  getUserPacks,
  getPackContents,
  getPackTypes,
} = require("../services/packService");
const { 
  checkFreeMintEligibility,
  verifyPackPurchaseTransaction,
  isTransactionHashUsed,
} = require("../services/blockchainService");
const { strictRateLimiter } = require("../middleware/rateLimiter");
const config = require("../config");

const router = express.Router();

/**
 * GET /api/packs/types
 * Get all available pack types
 */
router.get("/types", async (req, res) => {
  try {
    const packTypes = await getPackTypes();

    res.json({
      packs: packTypes.map((pt) => ({
        id: pt.id,
        name: pt.name,
        description: pt.description,
        priceEth: parseFloat(pt.price_eth),
        cardsPerPack: pt.cards_per_pack,
        isFree: pt.is_free === 1,
        chances: {
          common: parseFloat(pt.common_chance),
          uncommon: parseFloat(pt.uncommon_chance),
          rare: parseFloat(pt.rare_chance),
          legendary: parseFloat(pt.legendary_chance),
        },
      })),
    });
  } catch (error) {
    console.error("Get pack types error:", error);
    res.status(500).json({ error: "Failed to get pack types" });
  }
});

/**
 * GET /api/packs/my-packs
 * Get user's packs
 */
router.get("/my-packs", async (req, res) => {
  try {
    const includeOpened = req.query.includeOpened === "true";
    const packs = await getUserPacks(req.user.id, includeOpened);

    res.json({
      packs: packs.map((p) => ({
        id: p.id,
        packType: p.pack_type,
        description: p.description,
        isOpened: p.is_opened === 1,
        purchasedAt: p.purchased_at,
        openedAt: p.opened_at,
        transactionHash: p.purchase_transaction_hash,
      })),
    });
  } catch (error) {
    console.error("Get my packs error:", error);
    res.status(500).json({ error: "Failed to get packs" });
  }
});

/**
 * GET /api/packs/:packId/contents
 * Get contents of an opened pack
 */
router.get("/:packId/contents", async (req, res) => {
  try {
    const packId = parseInt(req.params.packId, 10);
    const cards = await getPackContents(packId, req.user.id);

    if (cards.length === 0) {
      return res.status(404).json({ error: "Pack not found or not opened yet" });
    }

    res.json({
      packId,
      cards: cards.map((c) => ({
        packCardId: c.id,
        cardId: c.card_id,
        name: c.name,
        rarity: c.rarity,
        attackPower: c.attack_power,
        defensePower: c.defense_power,
        imageUrl: c.image_url,
        metadataUri: c.metadata_uri,
        isMinted: c.is_minted === 1,
        mintTransactionHash: c.mint_transaction_hash,
      })),
    });
  } catch (error) {
    console.error("Get pack contents error:", error);
    res.status(500).json({ error: "Failed to get pack contents" });
  }
});

/**
 * POST /api/packs/claim-free
 * Claim weekly free pack
 */
router.post("/claim-free", strictRateLimiter, async (req, res) => {
  try {
    // Check eligibility
    const eligibility = await checkFreeMintEligibility(
      req.user.id,
      req.user.wallet_address
    );

    if (!eligibility.eligible) {
      return res.status(400).json({
        error: eligibility.message,
        reason: eligibility.reason,
        details: eligibility.details,
      });
    }

    // Claim free pack
    const result = await claimFreePack(req.user.id, req.user.wallet_address);

    res.json({
      success: true,
      message: "Free pack claimed successfully!",
      packId: result.packId,
      week: result.week,
      year: result.year,
    });
  } catch (error) {
    console.error("Claim free pack error:", error);
    res.status(500).json({ error: error.message || "Failed to claim free pack" });
  }
});

/**
 * POST /api/packs/purchase
 * Purchase a pack with REAL blockchain transaction verification
 * 
 * Flow:
 * 1. Frontend sends ETH to treasury wallet address
 * 2. Frontend waits for transaction confirmation
 * 3. Frontend sends transactionHash to this endpoint
 * 4. Backend verifies on-chain: recipient, amount, sender
 * 5. Only then creates the pack in database
 */
router.post("/purchase", strictRateLimiter, async (req, res) => {
  try {
    const { packType, transactionHash } = req.body;

    // Validate pack type
    const validPacks = ["beginner", "loyalist", "legendary"];
    if (!validPacks.includes(packType)) {
      return res.status(400).json({ error: "Invalid pack type" });
    }

    if (!transactionHash) {
      return res.status(400).json({ error: "Transaction hash required" });
    }

    // Check if transaction hash already used (prevent double-spend)
    const alreadyUsed = await isTransactionHashUsed(transactionHash);
    if (alreadyUsed) {
      return res.status(400).json({ error: "Transaction already used for a purchase" });
    }

    const priceEth = config.packPrices[packType];
    const userWallet = req.user.wallet_address;

    // VERIFY TRANSACTION ON-CHAIN
    console.log(`[PACK_PURCHASE] Verifying tx ${transactionHash} for ${packType} pack (${priceEth} ETH)`);
    
    let verification;
    try {
      verification = await verifyPackPurchaseTransaction(
        transactionHash,
        userWallet,
        priceEth
      );
    } catch (verifyError) {
      console.error(`[PACK_PURCHASE] Verification failed:`, verifyError.message);
      return res.status(400).json({ 
        error: "Transaction verification failed", 
        details: verifyError.message 
      });
    }

    console.log(`[PACK_PURCHASE] Transaction verified:`, verification);

    // Transaction verified - now create the pack
    const result = await purchasePack(
      req.user.id,
      packType,
      transactionHash,
      priceEth
    );

    res.json({
      success: true,
      message: "Pack purchased successfully!",
      verified: true,
      ...result,
    });
  } catch (error) {
    console.error("Purchase pack error:", error);
    res.status(500).json({ error: error.message || "Failed to purchase pack" });
  }
});

/**
 * POST /api/packs/:packId/open
 * Open a pack and reveal cards
 */
router.post("/:packId/open", strictRateLimiter, async (req, res) => {
  try {
    const packId = parseInt(req.params.packId, 10);

    // Open pack
    const result = await openPack(packId);

    res.json({
      success: true,
      message: "Pack opened successfully!",
      ...result,
    });
  } catch (error) {
    console.error("Open pack error:", error);
    res.status(500).json({ error: error.message || "Failed to open pack" });
  }
});

/**
 * POST /api/packs/mint
 * Mint a single card from an opened pack
 */
router.post("/mint", strictRateLimiter, async (req, res) => {
  try {
    const { packCardId } = req.body;

    if (!packCardId) {
      return res.status(400).json({ error: "packCardId required" });
    }

    const result = await mintCard(
      req.user.id,
      req.user.wallet_address,
      packCardId
    );

    res.json({
      success: true,
      message: "Card minted successfully!",
      ...result,
    });
  } catch (error) {
    console.error("Mint card error:", error);
    res.status(500).json({ error: error.message || "Failed to mint card" });
  }
});

/**
 * POST /api/packs/batch-mint
 * Mint multiple cards from an opened pack
 */
router.post("/batch-mint", strictRateLimiter, async (req, res) => {
  try {
    const { packCardIds } = req.body;

    if (!Array.isArray(packCardIds) || packCardIds.length === 0) {
      return res.status(400).json({ error: "packCardIds must be a non-empty array" });
    }

    if (packCardIds.length > 10) {
      return res.status(400).json({ error: "Maximum 10 cards per batch" });
    }

    const results = await batchMintCards(
      req.user.id,
      req.user.wallet_address,
      packCardIds
    );

    const successful = results.filter((r) => r.success);
    const failed = results.filter((r) => !r.success);

    res.json({
      success: failed.length === 0,
      message: `Minted ${successful.length}/${results.length} cards`,
      results,
    });
  } catch (error) {
    console.error("Batch mint error:", error);
    res.status(500).json({ error: error.message || "Failed to batch mint" });
  }
});

/**
 * GET /api/packs/prices
 * Get pack prices
 */
router.get("/prices", (req, res) => {
  res.json({
    prices: {
      beginner: {
        eth: config.packPrices.beginner,
        treasury: config.treasuryWalletAddress,
      },
      loyalist: {
        eth: config.packPrices.loyalist,
        treasury: config.treasuryWalletAddress,
      },
      legendary: {
        eth: config.packPrices.legendary,
        treasury: config.treasuryWalletAddress,
      },
    },
    note: "Send ETH to treasury wallet with pack type in data field",
  });
});

module.exports = router;
