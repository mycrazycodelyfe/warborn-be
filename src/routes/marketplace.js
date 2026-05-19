const express = require("express");
const {
  createListing,
  confirmListingTransfer,
  cancelListing,
  buyListing,
  getListings,
  getUserListings,
  getUserPurchases,
  getUserSales,
} = require("../services/marketplaceService");
const { strictRateLimiter } = require("../middleware/rateLimiter");
const { optionalAuth } = require("../middleware/auth");
const config = require("../config");

const router = express.Router();

/**
 * GET /api/marketplace/listings
 * Get active marketplace listings
 */
router.get("/listings", optionalAuth, async (req, res) => {
  try {
    const filters = {
      rarity: req.query.rarity,
      minPrice: req.query.minPrice ? parseFloat(req.query.minPrice) : null,
      maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice) : null,
      cardId: req.query.cardId ? parseInt(req.query.cardId, 10) : null,
      limit: req.query.limit || 50,
      offset: req.query.offset || 0,
    };

    const listings = await getListings(filters);

    res.json({
      listings: listings.map((l) => ({
        id: l.id,
        cardId: l.card_id,
        name: l.name,
        rarity: l.rarity,
        attackPower: l.attack_power,
        defensePower: l.defense_power,
        imageUrl: l.image_url,
        quantity: l.quantity,
        priceEth: parseFloat(l.price_eth),
        seller: {
          username: l.seller_username,
          wallet: l.seller_wallet,
        },
        listedAt: l.listed_at,
      })),
    });
  } catch (error) {
    console.error("Get listings error:", error);
    res.status(500).json({ error: "Failed to get listings" });
  }
});

/**
 * GET /api/marketplace/my-listings
 * Get user's listings
 */
router.get("/my-listings", async (req, res) => {
  try {
    const status = req.query.status || null;
    const listings = await getUserListings(req.user.id, status);

    res.json({
      listings: listings.map((l) => ({
        id: l.id,
        cardId: l.card_id,
        name: l.name,
        rarity: l.rarity,
        imageUrl: l.image_url,
        quantity: l.quantity,
        priceEth: parseFloat(l.price_eth),
        status: l.status,
        listedAt: l.listed_at,
        soldAt: l.sold_at,
        cancelledAt: l.cancelled_at,
      })),
    });
  } catch (error) {
    console.error("Get my listings error:", error);
    res.status(500).json({ error: "Failed to get listings" });
  }
});

/**
 * GET /api/marketplace/my-purchases
 * Get user's purchase history
 */
router.get("/my-purchases", async (req, res) => {
  try {
    const purchases = await getUserPurchases(req.user.id);

    res.json({
      purchases: purchases.map((p) => ({
        id: p.id,
        listingId: p.listing_id,
        cardId: p.card_id,
        name: p.name,
        rarity: p.rarity,
        imageUrl: p.image_url,
        quantity: p.quantity,
        priceEth: parseFloat(p.sale_price_eth),
        completedAt: p.completed_at,
      })),
    });
  } catch (error) {
    console.error("Get my purchases error:", error);
    res.status(500).json({ error: "Failed to get purchases" });
  }
});

/**
 * GET /api/marketplace/my-sales
 * Get user's sales history
 */
router.get("/my-sales", async (req, res) => {
  try {
    const sales = await getUserSales(req.user.id);

    res.json({
      sales: sales.map((s) => ({
        id: s.id,
        listingId: s.listing_id,
        cardId: s.card_id,
        name: s.name,
        rarity: s.rarity,
        imageUrl: s.image_url,
        quantity: s.quantity,
        salePriceEth: parseFloat(s.sale_price_eth),
        platformFeeEth: parseFloat(s.platform_fee_eth),
        receivedEth: parseFloat(s.seller_received_eth),
        completedAt: s.completed_at,
      })),
    });
  } catch (error) {
    console.error("Get my sales error:", error);
    res.status(500).json({ error: "Failed to get sales" });
  }
});

/**
 * POST /api/marketplace/list
 * Create a new listing
 */
router.post("/list", strictRateLimiter, async (req, res) => {
  try {
    const { cardId, quantity, priceEth } = req.body;

    if (!cardId || !quantity || !priceEth) {
      return res.status(400).json({ error: "cardId, quantity, and priceEth are required" });
    }

    if (quantity < 1) {
      return res.status(400).json({ error: "Quantity must be at least 1" });
    }

    if (priceEth <= 0) {
      return res.status(400).json({ error: "Price must be greater than 0" });
    }

    const result = await createListing(
      req.user.id,
      req.user.wallet_address,
      cardId,
      quantity,
      priceEth
    );

    res.json({
      success: true,
      message: result.message,
      listing: {
        id: result.listingId,
        cardId: result.cardId,
        quantity: result.quantity,
        priceEth: result.priceEth,
        status: result.status,
      },
      nextStep: {
        action: "Transfer NFT to treasury wallet",
        treasuryWallet: result.treasuryWallet,
        then: `Call POST /api/marketplace/listings/${result.listingId}/confirm with transactionHash`,
      },
    });
  } catch (error) {
    console.error("Create listing error:", error);
    res.status(500).json({ error: error.message || "Failed to create listing" });
  }
});

/**
 * POST /api/marketplace/listings/:listingId/confirm
 * Confirm NFT transfer to treasury
 */
router.post("/listings/:listingId/confirm", async (req, res) => {
  try {
    const listingId = parseInt(req.params.listingId, 10);
    const { transactionHash } = req.body;

    if (!transactionHash) {
      return res.status(400).json({ error: "transactionHash required" });
    }

    const result = await confirmListingTransfer(listingId, transactionHash);

    res.json({
      success: true,
      message: "Listing confirmed and active",
      listingId: result.listingId,
    });
  } catch (error) {
    console.error("Confirm listing error:", error);
    res.status(500).json({ error: error.message || "Failed to confirm listing" });
  }
});

/**
 * POST /api/marketplace/listings/:listingId/cancel
 * Cancel a listing
 */
router.post("/listings/:listingId/cancel", strictRateLimiter, async (req, res) => {
  try {
    const listingId = parseInt(req.params.listingId, 10);

    const result = await cancelListing(listingId, req.user.id);

    res.json({
      success: true,
      message: "Listing cancelled",
      listingId: result.listingId,
      nftTransferTx: result.transferTxHash,
    });
  } catch (error) {
    console.error("Cancel listing error:", error);
    res.status(500).json({ error: error.message || "Failed to cancel listing" });
  }
});

/**
 * POST /api/marketplace/listings/:listingId/buy
 * Buy a listing
 */
router.post("/listings/:listingId/buy", strictRateLimiter, async (req, res) => {
  try {
    const listingId = parseInt(req.params.listingId, 10);
    const { paymentTransactionHash } = req.body;

    if (!paymentTransactionHash) {
      return res.status(400).json({ error: "paymentTransactionHash required" });
    }

    const result = await buyListing(
      listingId,
      req.user.id,
      req.user.wallet_address,
      paymentTransactionHash
    );

    res.json({
      success: true,
      message: "Purchase completed",
      ...result,
    });
  } catch (error) {
    console.error("Buy listing error:", error);
    res.status(500).json({ error: error.message || "Failed to buy listing" });
  }
});

/**
 * GET /api/marketplace/info
 * Get marketplace info
 */
router.get("/info", (req, res) => {
  res.json({
    platformFeePercentage: config.game.marketplaceFeePercentage,
    treasuryWallet: config.treasuryWalletAddress,
    howItWorks: {
      selling: [
        "1. Call POST /api/marketplace/list with cardId, quantity, priceEth",
        "2. Transfer NFT to treasury wallet",
        "3. Call POST /api/marketplace/listings/:id/confirm with transactionHash",
        "4. Wait for buyer",
        "5. Receive ETH (minus platform fee) when sold",
      ],
      buying: [
        "1. Browse listings with GET /api/marketplace/listings",
        "2. Send ETH to treasury wallet (listing price)",
        "3. Call POST /api/marketplace/listings/:id/buy with paymentTransactionHash",
        "4. Receive NFT",
      ],
    },
  });
});

module.exports = router;
