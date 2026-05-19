const jwt = require("jsonwebtoken");
const { PrivyClient } = require("@privy-io/server-auth");
const config = require("../config");
const { pool } = require("../config/database");
const { normalizeAddress } = require("../utils/helpers");

// Initialize Privy client
let privyClient = null;
if (config.privy.appId && config.privy.appSecret) {
  privyClient = new PrivyClient(config.privy.appId, config.privy.appSecret);
  console.log("[v0] Privy client initialized with appId:", config.privy.appId);
} else {
  console.log("[v0] WARNING: Privy credentials not set. PRIVY_APP_ID:", !!config.privy.appId, "PRIVY_APP_SECRET:", !!config.privy.appSecret);
}

/**
 * Verify Privy authentication token
 */
async function verifyPrivyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    console.log("[v0] Auth header present:", !!authHeader);
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.log("[v0] No authorization token provided");
      return res.status(401).json({ error: "No authorization token provided" });
    }

    const token = authHeader.substring(7);
    console.log("[v0] Token length:", token.length);
    
    if (!privyClient) {
      console.log("[v0] Privy client not configured. PRIVY_APP_ID:", !!config.privy.appId, "PRIVY_APP_SECRET:", !!config.privy.appSecret);
      return res.status(500).json({ error: "Authentication service not configured. Check PRIVY_APP_ID and PRIVY_APP_SECRET in .env" });
    }

    console.log("[v0] Verifying Privy token...");
    
    // Verify the Privy token
    const verifiedClaims = await privyClient.verifyAuthToken(token);
    console.log("[v0] Token verified, userId:", verifiedClaims.userId);
    
    // Get the user's wallet address from Privy
    const privyUser = await privyClient.getUser(verifiedClaims.userId);
    console.log("[v0] Privy user retrieved:", !!privyUser);
    
    // Find the wallet address (embedded or linked)
    let walletAddress = null;
    
    if (privyUser.wallet) {
      walletAddress = privyUser.wallet.address;
    } else if (privyUser.linkedAccounts) {
      const walletAccount = privyUser.linkedAccounts.find(
        (account) => account.type === "wallet"
      );
      if (walletAccount) {
        walletAddress = walletAccount.address;
      }
    }

    if (!walletAddress) {
      return res.status(401).json({ error: "No wallet connected to Privy account" });
    }

    walletAddress = normalizeAddress(walletAddress);

    // Get or create user in database
    const [users] = await pool.execute(
      "SELECT * FROM users WHERE wallet_address = ?",
      [walletAddress]
    );

    let user;
    if (users.length === 0) {
      // Create new user
      const [result] = await pool.execute(
        "INSERT INTO users (wallet_address, privy_user_id, last_login_at) VALUES (?, ?, NOW())",
        [walletAddress, verifiedClaims.userId]
      );
      user = {
        id: result.insertId,
        wallet_address: walletAddress,
        privy_user_id: verifiedClaims.userId,
      };
      
      // Initialize player stats
      await pool.execute(
        "INSERT INTO player_stats (user_id) VALUES (?)",
        [result.insertId]
      );
    } else {
      user = users[0];
      // Update last login and privy user id if needed
      await pool.execute(
        "UPDATE users SET last_login_at = NOW(), privy_user_id = ? WHERE id = ?",
        [verifiedClaims.userId, user.id]
      );
    }

    // Check if user is banned
    if (user.is_banned) {
      return res.status(403).json({ error: "Account is banned", reason: user.ban_reason });
    }

    // Attach user to request
    req.user = user;
    req.privyUser = privyUser;
    
    next();
  } catch (error) {
    console.error("[v0] Auth middleware error:", error.message);
    console.error("[v0] Full error:", error);
    
    if (error.message?.includes("expired")) {
      return res.status(401).json({ error: "Token expired" });
    }
    if (error.message?.includes("invalid")) {
      return res.status(401).json({ error: "Invalid token" });
    }
    
    return res.status(401).json({ error: "Authentication failed", details: error.message });
  }
}

/**
 * Optional auth - doesn't fail if no token, but attaches user if valid
 */
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  try {
    const token = authHeader.substring(7);
    
    if (!privyClient) {
      return next();
    }

    const verifiedClaims = await privyClient.verifyAuthToken(token);
    const privyUser = await privyClient.getUser(verifiedClaims.userId);
    
    let walletAddress = null;
    if (privyUser.wallet) {
      walletAddress = privyUser.wallet.address;
    } else if (privyUser.linkedAccounts) {
      const walletAccount = privyUser.linkedAccounts.find(
        (account) => account.type === "wallet"
      );
      if (walletAccount) {
        walletAddress = walletAccount.address;
      }
    }

    if (walletAddress) {
      walletAddress = normalizeAddress(walletAddress);
      const [users] = await pool.execute(
        "SELECT * FROM users WHERE wallet_address = ?",
        [walletAddress]
      );
      
      if (users.length > 0 && !users[0].is_banned) {
        req.user = users[0];
        req.privyUser = privyUser;
      }
    }
  } catch (error) {
    // Silent fail for optional auth
    console.log("Optional auth failed:", error.message);
  }
  
  next();
}

/**
 * Generate internal JWT token (for session management)
 */
function generateToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      walletAddress: user.wallet_address,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

/**
 * Verify internal JWT token
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    return null;
  }
}

module.exports = {
  verifyPrivyToken,
  optionalAuth,
  generateToken,
  verifyToken,
  privyClient,
};
