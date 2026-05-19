const express = require("express");
const { pool } = require("../config/database");
const { generateToken, verifyPrivyToken } = require("../middleware/auth");
const { normalizeAddress } = require("../utils/helpers");

const router = express.Router();

/**
 * POST /api/auth/login
 * Login/Register with Privy - creates session
 * Note: The actual Privy verification happens in the auth middleware
 */
router.post("/login", verifyPrivyToken, async (req, res) => {
  try {
    // User is already verified by middleware
    const user = req.user;

    // Generate internal JWT for session management
    const token = generateToken(user);

    // Get player stats
    const [stats] = await pool.execute(
      "SELECT * FROM player_stats WHERE user_id = ?",
      [user.id]
    );

    res.json({
      success: true,
      user: {
        id: user.id,
        walletAddress: user.wallet_address,
        username: user.username,
        avatarUrl: user.avatar_url,
        createdAt: user.created_at,
      },
      stats: stats[0] || null,
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Login failed" });
  }
});

/**
 * GET /api/auth/me
 * Get current user info
 */
router.get("/me", verifyPrivyToken, async (req, res) => {
  try {
    const user = req.user;

    // Get player stats
    const [stats] = await pool.execute(
      "SELECT * FROM player_stats WHERE user_id = ?",
      [user.id]
    );

    // Get NFT count
    const [nfts] = await pool.execute(
      "SELECT SUM(quantity) as total FROM user_nfts WHERE user_id = ?",
      [user.id]
    );

    // Get unopened packs count
    const [packs] = await pool.execute(
      "SELECT COUNT(*) as count FROM user_packs WHERE user_id = ? AND is_opened = FALSE",
      [user.id]
    );

    res.json({
      user: {
        id: user.id,
        walletAddress: user.wallet_address,
        username: user.username,
        avatarUrl: user.avatar_url,
        createdAt: user.created_at,
      },
      stats: stats[0] || null,
      nftCount: parseInt(nfts[0]?.total || 0, 10),
      unopenedPacks: packs[0]?.count || 0,
    });
  } catch (error) {
    console.error("Get user error:", error);
    res.status(500).json({ error: "Failed to get user info" });
  }
});

/**
 * PUT /api/auth/profile
 * Update user profile
 */
router.put("/profile", verifyPrivyToken, async (req, res) => {
  try {
    const { username, avatarUrl } = req.body;
    const userId = req.user.id;

    // Validate username
    if (username) {
      if (username.length < 3 || username.length > 50) {
        return res.status(400).json({ error: "Username must be 3-50 characters" });
      }

      // Check if username is taken
      const [existing] = await pool.execute(
        "SELECT id FROM users WHERE username = ? AND id != ?",
        [username, userId]
      );

      if (existing.length > 0) {
        return res.status(400).json({ error: "Username already taken" });
      }
    }

    // Update profile
    await pool.execute(
      "UPDATE users SET username = COALESCE(?, username), avatar_url = COALESCE(?, avatar_url) WHERE id = ?",
      [username || null, avatarUrl || null, userId]
    );

    const [updated] = await pool.execute("SELECT * FROM users WHERE id = ?", [userId]);

    res.json({
      success: true,
      user: {
        id: updated[0].id,
        walletAddress: updated[0].wallet_address,
        username: updated[0].username,
        avatarUrl: updated[0].avatar_url,
      },
    });
  } catch (error) {
    console.error("Update profile error:", error);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

/**
 * GET /api/auth/nonce/:address
 * Get nonce for wallet signature (if needed for manual verification)
 */
router.get("/nonce/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);

    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    // Generate a random nonce
    const nonce = `Sign this message to login to Warborn: ${Date.now()}-${Math.random().toString(36).substring(7)}`;

    res.json({ nonce });
  } catch (error) {
    console.error("Nonce error:", error);
    res.status(500).json({ error: "Failed to generate nonce" });
  }
});

/**
 * POST /api/auth/nonce
 * Get nonce for wallet signature (POST version for compatibility)
 */
router.post("/nonce", async (req, res) => {
  try {
    const { address } = req.body;
    const normalizedAddress = normalizeAddress(address);

    if (!normalizedAddress) {
      return res.status(400).json({ error: "Invalid or missing address" });
    }

    // Generate a random nonce
    const nonce = `Sign this message to login to Warborn: ${Date.now()}-${Math.random().toString(36).substring(7)}`;

    res.json({ nonce, address: normalizedAddress });
  } catch (error) {
    console.error("Nonce error:", error);
    res.status(500).json({ error: "Failed to generate nonce" });
  }
});

module.exports = router;
