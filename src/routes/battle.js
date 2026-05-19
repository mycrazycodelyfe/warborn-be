const express = require("express");
const {
  createLobby,
  getLobby,
  joinLobby,
  leaveLobby,
  setPlayerReady,
  startBattle,
  getBattleState,
  submitBattleAction,
  getOpenLobbies,
  confirmBet,
  getBetTiers,
  validateBetAmount,
  BET_TYPE,
} = require("../services/battleService");
const { pool } = require("../config/database");
const config = require("../config");

const router = express.Router();

/**
 * GET /api/battle/bet-tiers
 * Get available fixed bet tiers
 */
router.get("/bet-tiers", async (req, res) => {
  try {
    const tiers = getBetTiers();
    res.json({
      tiers,
      minCustomBet: config.betting.minBetEth,
      maxCustomBet: config.betting.maxBetEth,
      platformFeePercentage: config.betting.platformFeePercentage,
      bettingWallet: config.betting.walletAddress,
    });
  } catch (error) {
    console.error("Get bet tiers error:", error);
    res.status(500).json({ error: "Failed to get bet tiers" });
  }
});

/**
 * GET /api/battle/lobbies
 * Get list of open lobbies with optional filters
 */
router.get("/lobbies", async (req, res) => {
  try {
    const { betType, minBet, maxBet } = req.query;
    
    const filters = {};
    if (betType) filters.betType = betType;
    if (minBet) filters.minBet = parseFloat(minBet);
    if (maxBet) filters.maxBet = parseFloat(maxBet);
    
    const lobbies = await getOpenLobbies(filters);
    res.json({ lobbies });
  } catch (error) {
    console.error("Get lobbies error:", error);
    res.status(500).json({ error: "Failed to get lobbies" });
  }
});

/**
 * GET /api/battle/lobby/:lobbyId
 * Get lobby details
 */
router.get("/lobby/:lobbyId", async (req, res) => {
  try {
    const lobby = await getLobby(req.params.lobbyId);

    if (!lobby) {
      return res.status(404).json({ error: "Lobby not found" });
    }

    res.json({ lobby });
  } catch (error) {
    console.error("Get lobby error:", error);
    res.status(500).json({ error: "Failed to get lobby" });
  }
});

/**
 * POST /api/battle/lobby/create
 * Create a new lobby with optional betting
 */
router.post("/lobby/create", async (req, res) => {
  try {
    const { deckId, betAmount = 0, betType = 'free' } = req.body;

    if (!deckId) {
      return res.status(400).json({ error: "deckId required" });
    }

    // Validate bet type
    if (!['free', 'fixed', 'custom'].includes(betType)) {
      return res.status(400).json({ error: "Invalid betType. Must be 'free', 'fixed', or 'custom'" });
    }

    // Validate bet amount for non-free lobbies
    if (betType !== 'free') {
      if (betType === 'custom') {
        const validation = validateBetAmount(betAmount);
        if (!validation.valid) {
          return res.status(400).json({ error: validation.error });
        }
      } else if (betType === 'fixed') {
        const tiers = getBetTiers();
        if (!tiers.includes(betAmount)) {
          return res.status(400).json({ error: `Invalid bet tier. Available: ${tiers.join(', ')} ETH` });
        }
      }
    }

    // Verify deck belongs to user
    const [decks] = await pool.execute(
      "SELECT * FROM user_decks WHERE id = ? AND user_id = ?",
      [deckId, req.user.id]
    );

    if (decks.length === 0) {
      return res.status(400).json({ error: "Invalid deck" });
    }

    const lobby = await createLobby(
      req.user.id,
      req.user.wallet_address,
      deckId,
      betType === 'free' ? 0 : betAmount,
      betType
    );

    res.json({
      success: true,
      message: "Lobby created",
      lobby,
      betInfo: {
        betAmount: lobby.betAmount,
        betType: lobby.betType,
        bettingWallet: lobby.betAmount > 0 ? config.betting.walletAddress : null,
      }
    });
  } catch (error) {
    console.error("Create lobby error:", error);
    res.status(500).json({ error: error.message || "Failed to create lobby" });
  }
});

/**
 * POST /api/battle/lobby/:lobbyId/join
 * Join a lobby
 */
router.post("/lobby/:lobbyId/join", async (req, res) => {
  try {
    const { deckId } = req.body;

    if (!deckId) {
      return res.status(400).json({ error: "deckId required" });
    }

    // Verify deck belongs to user
    const [decks] = await pool.execute(
      "SELECT * FROM user_decks WHERE id = ? AND user_id = ?",
      [deckId, req.user.id]
    );

    if (decks.length === 0) {
      return res.status(400).json({ error: "Invalid deck" });
    }

    const lobby = await joinLobby(
      req.params.lobbyId,
      req.user.id,
      req.user.wallet_address,
      deckId
    );

    res.json({
      success: true,
      message: "Joined lobby",
      lobby,
      betInfo: {
        betAmount: lobby.betAmount,
        betType: lobby.betType,
        bettingWallet: lobby.betAmount > 0 ? config.betting.walletAddress : null,
        requiresBetDeposit: lobby.betAmount > 0,
      }
    });
  } catch (error) {
    console.error("Join lobby error:", error);
    res.status(500).json({ error: error.message || "Failed to join lobby" });
  }
});

/**
 * POST /api/battle/lobby/:lobbyId/confirm-bet
 * Confirm bet deposit with transaction hash
 */
router.post("/lobby/:lobbyId/confirm-bet", async (req, res) => {
  try {
    const { txHash } = req.body;

    if (!txHash) {
      return res.status(400).json({ error: "txHash required" });
    }

    const lobby = await confirmBet(
      req.params.lobbyId,
      req.user.id,
      txHash
    );

    res.json({
      success: true,
      message: "Bet confirmed",
      lobby,
    });
  } catch (error) {
    console.error("Confirm bet error:", error);
    res.status(500).json({ error: error.message || "Failed to confirm bet" });
  }
});

/**
 * POST /api/battle/lobby/:lobbyId/leave
 * Leave a lobby
 */
router.post("/lobby/:lobbyId/leave", async (req, res) => {
  try {
    const result = await leaveLobby(req.params.lobbyId, req.user.id);

    res.json({
      success: true,
      message: result.deleted ? "Lobby deleted" : "Left lobby",
      ...result,
    });
  } catch (error) {
    console.error("Leave lobby error:", error);
    res.status(500).json({ error: error.message || "Failed to leave lobby" });
  }
});

/**
 * POST /api/battle/lobby/:lobbyId/ready
 * Toggle ready status
 */
router.post("/lobby/:lobbyId/ready", async (req, res) => {
  try {
    const { ready } = req.body;

    const lobby = await setPlayerReady(
      req.params.lobbyId,
      req.user.id,
      ready !== false
    );

    res.json({
      success: true,
      lobby,
    });
  } catch (error) {
    console.error("Set ready error:", error);
    res.status(500).json({ error: error.message || "Failed to set ready status" });
  }
});

/**
 * POST /api/battle/lobby/:lobbyId/start
 * Start battle (owner only)
 */
router.post("/lobby/:lobbyId/start", async (req, res) => {
  try {
    const result = await startBattle(req.params.lobbyId, req.user.id);

    res.json({
      success: true,
      message: "Battle started",
      lobby: result.lobby,
      battleState: result.battleState,
    });
  } catch (error) {
    console.error("Start battle error:", error);
    res.status(500).json({ error: error.message || "Failed to start battle" });
  }
});

/**
 * GET /api/battle/state/:lobbyId
 * Get current battle state
 */
router.get("/state/:lobbyId", async (req, res) => {
  try {
    const state = await getBattleState(req.params.lobbyId);

    if (!state) {
      return res.status(404).json({ error: "Battle not found" });
    }

    // Hide opponent's selection if not both submitted
    const sanitizedState = { ...state };

    if (state.player1.id === req.user.id) {
      if (state.player2.selectedCard !== null && state.player1.selectedCard === null) {
        sanitizedState.player2 = {
          ...state.player2,
          selectedCard: "hidden",
          action: "hidden",
        };
      }
    } else if (state.player2.id === req.user.id) {
      if (state.player1.selectedCard !== null && state.player2.selectedCard === null) {
        sanitizedState.player1 = {
          ...state.player1,
          selectedCard: "hidden",
          action: "hidden",
        };
      }
    }

    res.json({ battleState: sanitizedState });
  } catch (error) {
    console.error("Get battle state error:", error);
    res.status(500).json({ error: "Failed to get battle state" });
  }
});

/**
 * POST /api/battle/action/:lobbyId
 * Submit battle action
 */
router.post("/action/:lobbyId", async (req, res) => {
  try {
    const { cardIndex, action } = req.body;

    if (cardIndex === undefined || !action) {
      return res.status(400).json({ error: "cardIndex and action required" });
    }

    const state = await submitBattleAction(
      req.params.lobbyId,
      req.user.id,
      cardIndex,
      action
    );

    res.json({
      success: true,
      battleState: state,
    });
  } catch (error) {
    console.error("Submit action error:", error);
    res.status(500).json({ error: error.message || "Failed to submit action" });
  }
});

/**
 * GET /api/battle/history
 * Get user's battle history
 */
router.get("/history", async (req, res) => {
  try {
    const [battles] = await pool.execute(
      `SELECT b.*, 
              u1.username as player1_username, u1.wallet_address as player1_wallet,
              u2.username as player2_username, u2.wallet_address as player2_wallet,
              uw.username as winner_username
       FROM battles b
       JOIN users u1 ON b.player_1_id = u1.id
       JOIN users u2 ON b.player_2_id = u2.id
       LEFT JOIN users uw ON b.winner_id = uw.id
       WHERE b.player_1_id = ? OR b.player_2_id = ?
       ORDER BY b.started_at DESC
       LIMIT 50`,
      [req.user.id, req.user.id]
    );

    res.json({
      battles: battles.map((b) => ({
        id: b.id,
        lobbyId: b.lobby_id,
        player1: {
          id: b.player_1_id,
          username: b.player1_username,
          wallet: b.player1_wallet,
        },
        player2: {
          id: b.player_2_id,
          username: b.player2_username,
          wallet: b.player2_wallet,
        },
        winner: b.winner_id
          ? {
              id: b.winner_id,
              username: b.winner_username,
            }
          : null,
        totalRounds: b.total_rounds,
        betAmount: parseFloat(b.bet_amount_eth) || 0,
        prizePool: parseFloat(b.prize_pool_eth) || 0,
        platformFee: parseFloat(b.platform_fee_eth) || 0,
        winnerPayout: parseFloat(b.winner_payout_eth) || 0,
        status: b.status,
        startedAt: b.started_at,
        endedAt: b.ended_at,
        isWin: b.winner_id === req.user.id,
      })),
    });
  } catch (error) {
    console.error("Get battle history error:", error);
    res.status(500).json({ error: "Failed to get battle history" });
  }
});

/**
 * GET /api/battle/stats
 * Get user's battle stats
 */
router.get("/stats", async (req, res) => {
  try {
    const [stats] = await pool.execute(
      "SELECT * FROM player_stats WHERE user_id = ?",
      [req.user.id]
    );

    if (stats.length === 0) {
      return res.json({
        stats: {
          totalBattles: 0,
          totalWins: 0,
          totalLosses: 0,
          winRate: 0,
          winStreak: 0,
          bestWinStreak: 0,
          rating: 1000,
        },
      });
    }

    const s = stats[0];
    const winRate = s.total_battles > 0 ? (s.total_wins / s.total_battles) * 100 : 0;

    res.json({
      stats: {
        totalBattles: s.total_battles,
        totalWins: s.total_wins,
        totalLosses: s.total_losses,
        winRate: Math.round(winRate * 100) / 100,
        winStreak: s.win_streak,
        bestWinStreak: s.best_win_streak,
        totalDamageDealt: s.total_damage_dealt,
        totalDamageReceived: s.total_damage_received,
        rating: s.rating,
      },
    });
  } catch (error) {
    console.error("Get battle stats error:", error);
    res.status(500).json({ error: "Failed to get stats" });
  }
});

/**
 * GET /api/battle/leaderboard
 * Get battle leaderboard
 */
router.get("/leaderboard", async (req, res) => {
  try {
    const [leaderboard] = await pool.execute(
      `SELECT ps.*, u.username, u.wallet_address, u.avatar_url
       FROM player_stats ps
       JOIN users u ON ps.user_id = u.id
       WHERE ps.total_battles >= 5
       ORDER BY ps.rating DESC
       LIMIT 100`
    );

    res.json({
      leaderboard: leaderboard.map((entry, index) => ({
        rank: index + 1,
        userId: entry.user_id,
        username: entry.username || `Player_${entry.user_id}`,
        wallet: entry.wallet_address,
        avatarUrl: entry.avatar_url,
        rating: entry.rating,
        totalBattles: entry.total_battles,
        totalWins: entry.total_wins,
        winRate: Math.round((entry.total_wins / entry.total_battles) * 100),
        bestWinStreak: entry.best_win_streak,
      })),
    });
  } catch (error) {
    console.error("Get leaderboard error:", error);
    res.status(500).json({ error: "Failed to get leaderboard" });
  }
});

module.exports = router;
