const express = require("express");
const { pool } = require("../config/database");

const router = express.Router();

/**
 * GET /api/cards
 * Get all cards from database
 * Query params:
 *   - rarity: filter by rarity (common, uncommon, rare, legendary)
 *   - is_active: filter by active status (true/false)
 *   - limit: limit results (default 100)
 *   - offset: pagination offset (default 0)
 */
router.get("/", async (req, res) => {
  try {
    const { rarity, is_active, limit = 100, offset = 0 } = req.query;

    let query = "SELECT * FROM cards WHERE 1=1";
    const params = [];

    if (rarity) {
      query += " AND rarity = ?";
      params.push(rarity);
    }

    if (is_active !== undefined) {
      query += " AND is_active = ?";
      params.push(is_active === "true" ? 1 : 0);
    }

    query += " ORDER BY card_id ASC LIMIT ? OFFSET ?";
    params.push(parseInt(limit), parseInt(offset));

    const [rows] = await pool.execute(query, params);

    // Get total count
    let countQuery = "SELECT COUNT(*) as total FROM cards WHERE 1=1";
    const countParams = [];

    if (rarity) {
      countQuery += " AND rarity = ?";
      countParams.push(rarity);
    }

    if (is_active !== undefined) {
      countQuery += " AND is_active = ?";
      countParams.push(is_active === "true" ? 1 : 0);
    }

    const [countResult] = await pool.execute(countQuery, countParams);
    const total = countResult[0].total;

    res.json({
      success: true,
      cards: rows.map(formatCard),
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: parseInt(offset) + rows.length < total,
      },
    });
  } catch (error) {
    console.error("Get cards error:", error);
    res.status(500).json({ error: "Failed to fetch cards" });
  }
});

/**
 * GET /api/cards/rarity/:rarity
 * Get cards by rarity
 */
router.get("/rarity/:rarity", async (req, res) => {
  try {
    const { rarity } = req.params;
    const validRarities = ["common", "uncommon", "rare", "legendary"];

    if (!validRarities.includes(rarity)) {
      return res.status(400).json({ error: "Invalid rarity. Must be: common, uncommon, rare, or legendary" });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM cards WHERE rarity = ? AND is_active = 1 ORDER BY card_id ASC",
      [rarity]
    );

    res.json({
      success: true,
      rarity,
      count: rows.length,
      cards: rows.map(formatCard),
    });
  } catch (error) {
    console.error("Get cards by rarity error:", error);
    res.status(500).json({ error: "Failed to fetch cards" });
  }
});

/**
 * GET /api/cards/:cardId
 * Get single card by card_id (on-chain ID)
 */
router.get("/:cardId", async (req, res) => {
  try {
    const { cardId } = req.params;

    const [rows] = await pool.execute(
      "SELECT * FROM cards WHERE card_id = ?",
      [cardId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Card not found" });
    }

    res.json({
      success: true,
      card: formatCard(rows[0]),
    });
  } catch (error) {
    console.error("Get card error:", error);
    res.status(500).json({ error: "Failed to fetch card" });
  }
});

/**
 * GET /api/cards/batch/:cardIds
 * Get multiple cards by card_ids (comma-separated)
 * Example: /api/cards/batch/1,2,3,4,5
 */
router.get("/batch/:cardIds", async (req, res) => {
  try {
    const { cardIds } = req.params;
    const ids = cardIds.split(",").map((id) => parseInt(id.trim())).filter((id) => !isNaN(id));

    if (ids.length === 0) {
      return res.status(400).json({ error: "No valid card IDs provided" });
    }

    if (ids.length > 50) {
      return res.status(400).json({ error: "Maximum 50 cards per batch request" });
    }

    const placeholders = ids.map(() => "?").join(",");
    const [rows] = await pool.execute(
      `SELECT * FROM cards WHERE card_id IN (${placeholders})`,
      ids
    );

    // Create a map for easy lookup
    const cardMap = {};
    rows.forEach((row) => {
      cardMap[row.card_id] = formatCard(row);
    });

    res.json({
      success: true,
      cards: cardMap,
      found: rows.length,
      requested: ids.length,
    });
  } catch (error) {
    console.error("Get batch cards error:", error);
    res.status(500).json({ error: "Failed to fetch cards" });
  }
});

/**
 * GET /api/cards/stats/summary
 * Get card collection statistics
 */
router.get("/stats/summary", async (req, res) => {
  try {
    const [rarityStats] = await pool.execute(`
      SELECT 
        rarity,
        COUNT(*) as count,
        AVG(attack_power) as avg_attack,
        AVG(defense_power) as avg_defense,
        MAX(attack_power) as max_attack,
        MAX(defense_power) as max_defense
      FROM cards 
      WHERE is_active = 1
      GROUP BY rarity
      ORDER BY FIELD(rarity, 'common', 'uncommon', 'rare', 'legendary')
    `);

    const [totalStats] = await pool.execute(`
      SELECT 
        COUNT(*) as total_cards,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active_cards
      FROM cards
    `);

    res.json({
      success: true,
      stats: {
        total: totalStats[0].total_cards,
        active: totalStats[0].active_cards,
        byRarity: rarityStats.map((r) => ({
          rarity: r.rarity,
          count: r.count,
          avgAttack: parseFloat(r.avg_attack).toFixed(1),
          avgDefense: parseFloat(r.avg_defense).toFixed(1),
          maxAttack: r.max_attack,
          maxDefense: r.max_defense,
        })),
      },
    });
  } catch (error) {
    console.error("Get card stats error:", error);
    res.status(500).json({ error: "Failed to fetch card stats" });
  }
});

/**
 * Format card object for response
 */
function formatCard(row) {
  return {
    id: row.id,
    cardId: row.card_id,
    name: row.name,
    description: row.description,
    rarity: row.rarity,
    attackPower: row.attack_power,
    defensePower: row.defense_power,
    specialAbility: row.special_ability,
    imageUrl: row.image_url,
    metadataUri: row.metadata_uri,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}

module.exports = router;
