const express = require("express");
const { pool } = require("../config/database");

const router = express.Router();

/**
 * GET /api/collection
 * Get user's complete card collection (both unminted pack cards and minted NFTs)
 */
router.get("/", async (req, res) => {
  try {
    const userId = req.user.id;

    // Get unminted cards from opened packs
    const [unmintedCards] = await pool.execute(
      `SELECT 
        pc.id as pack_card_id,
        pc.card_id,
        pc.rarity,
        pc.is_minted,
        pc.revealed_at,
        c.name,
        c.description,
        c.attack_power,
        c.defense_power,
        c.special_ability,
        c.image_url,
        c.metadata_uri,
        up.id as pack_id,
        pt.name as pack_type
      FROM pack_cards pc
      JOIN cards c ON pc.card_id = c.card_id
      JOIN user_packs up ON pc.user_pack_id = up.id
      JOIN pack_types pt ON up.pack_type_id = pt.id
      WHERE up.user_id = ? AND pc.is_minted = FALSE
      ORDER BY pc.revealed_at DESC`,
      [userId]
    );

    // Get minted NFTs
    const [mintedCards] = await pool.execute(
      `SELECT 
        un.id as user_nft_id,
        un.card_id,
        un.quantity,
        un.acquired_at,
        c.name,
        c.description,
        c.rarity,
        c.attack_power,
        c.defense_power,
        c.special_ability,
        c.image_url,
        c.metadata_uri
      FROM user_nfts un
      JOIN cards c ON un.card_id = c.card_id
      WHERE un.user_id = ?
      ORDER BY un.acquired_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      collection: {
        unminted: unmintedCards.map(c => ({
          packCardId: c.pack_card_id,
          cardId: c.card_id,
          name: c.name,
          description: c.description,
          rarity: c.rarity,
          attackPower: c.attack_power,
          defensePower: c.defense_power,
          specialAbility: c.special_ability,
          imageUrl: c.image_url,
          metadataUri: c.metadata_uri,
          isMinted: false,
          packId: c.pack_id,
          packType: c.pack_type,
          revealedAt: c.revealed_at,
        })),
        minted: mintedCards.map(c => ({
          userNftId: c.user_nft_id,
          cardId: c.card_id,
          name: c.name,
          description: c.description,
          rarity: c.rarity,
          attackPower: c.attack_power,
          defensePower: c.defense_power,
          specialAbility: c.special_ability,
          imageUrl: c.image_url,
          metadataUri: c.metadata_uri,
          isMinted: true,
          quantity: c.quantity,
          acquiredAt: c.acquired_at,
        })),
      },
      summary: {
        totalUnminted: unmintedCards.length,
        totalMinted: mintedCards.reduce((sum, c) => sum + c.quantity, 0),
        totalCards: unmintedCards.length + mintedCards.reduce((sum, c) => sum + c.quantity, 0),
      }
    });
  } catch (error) {
    console.error("Get collection error:", error);
    res.status(500).json({ error: "Failed to get collection" });
  }
});

/**
 * GET /api/collection/unminted
 * Get only unminted cards (from opened packs, ready to mint)
 */
router.get("/unminted", async (req, res) => {
  try {
    const userId = req.user.id;

    const [cards] = await pool.execute(
      `SELECT 
        pc.id as pack_card_id,
        pc.card_id,
        pc.rarity,
        pc.revealed_at,
        c.name,
        c.description,
        c.attack_power,
        c.defense_power,
        c.special_ability,
        c.image_url,
        c.metadata_uri,
        up.id as pack_id,
        pt.name as pack_type
      FROM pack_cards pc
      JOIN cards c ON pc.card_id = c.card_id
      JOIN user_packs up ON pc.user_pack_id = up.id
      JOIN pack_types pt ON up.pack_type_id = pt.id
      WHERE up.user_id = ? AND pc.is_minted = FALSE
      ORDER BY pc.revealed_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      count: cards.length,
      cards: cards.map(c => ({
        packCardId: c.pack_card_id,
        cardId: c.card_id,
        name: c.name,
        description: c.description,
        rarity: c.rarity,
        attackPower: c.attack_power,
        defensePower: c.defense_power,
        specialAbility: c.special_ability,
        imageUrl: c.image_url,
        metadataUri: c.metadata_uri,
        packId: c.pack_id,
        packType: c.pack_type,
        revealedAt: c.revealed_at,
      })),
    });
  } catch (error) {
    console.error("Get unminted cards error:", error);
    res.status(500).json({ error: "Failed to get unminted cards" });
  }
});

/**
 * GET /api/collection/minted
 * Get only minted NFTs (on-chain cards)
 */
router.get("/minted", async (req, res) => {
  try {
    const userId = req.user.id;

    const [cards] = await pool.execute(
      `SELECT 
        un.id as user_nft_id,
        un.card_id,
        un.quantity,
        un.acquired_at,
        c.name,
        c.description,
        c.rarity,
        c.attack_power,
        c.defense_power,
        c.special_ability,
        c.image_url,
        c.metadata_uri
      FROM user_nfts un
      JOIN cards c ON un.card_id = c.card_id
      WHERE un.user_id = ?
      ORDER BY un.acquired_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      count: cards.reduce((sum, c) => sum + c.quantity, 0),
      uniqueCards: cards.length,
      cards: cards.map(c => ({
        userNftId: c.user_nft_id,
        cardId: c.card_id,
        name: c.name,
        description: c.description,
        rarity: c.rarity,
        attackPower: c.attack_power,
        defensePower: c.defense_power,
        specialAbility: c.special_ability,
        imageUrl: c.image_url,
        metadataUri: c.metadata_uri,
        quantity: c.quantity,
        acquiredAt: c.acquired_at,
      })),
    });
  } catch (error) {
    console.error("Get minted cards error:", error);
    res.status(500).json({ error: "Failed to get minted cards" });
  }
});

/**
 * GET /api/collection/stats
 * Get collection statistics
 */
router.get("/stats", async (req, res) => {
  try {
    const userId = req.user.id;

    // Get counts by rarity for unminted
    const [unmintedByRarity] = await pool.execute(
      `SELECT pc.rarity, COUNT(*) as count
       FROM pack_cards pc
       JOIN user_packs up ON pc.user_pack_id = up.id
       WHERE up.user_id = ? AND pc.is_minted = FALSE
       GROUP BY pc.rarity`,
      [userId]
    );

    // Get counts by rarity for minted
    const [mintedByRarity] = await pool.execute(
      `SELECT c.rarity, SUM(un.quantity) as count
       FROM user_nfts un
       JOIN cards c ON un.card_id = c.card_id
       WHERE un.user_id = ?
       GROUP BY c.rarity`,
      [userId]
    );

    // Get total unique cards owned (minted)
    const [uniqueOwned] = await pool.execute(
      `SELECT COUNT(DISTINCT un.card_id) as count FROM user_nfts un WHERE un.user_id = ?`,
      [userId]
    );

    // Get total cards in game
    const [totalCards] = await pool.execute(
      `SELECT COUNT(*) as count FROM cards WHERE is_active = TRUE`
    );

    // Convert to objects
    const unmintedStats = {};
    unmintedByRarity.forEach(r => { unmintedStats[r.rarity] = parseInt(r.count); });
    
    const mintedStats = {};
    mintedByRarity.forEach(r => { mintedStats[r.rarity] = parseInt(r.count); });

    res.json({
      success: true,
      stats: {
        unminted: {
          total: Object.values(unmintedStats).reduce((a, b) => a + b, 0),
          byRarity: unmintedStats,
        },
        minted: {
          total: Object.values(mintedStats).reduce((a, b) => a + b, 0),
          byRarity: mintedStats,
        },
        collection: {
          uniqueCardsOwned: parseInt(uniqueOwned[0]?.count || 0),
          totalCardsInGame: parseInt(totalCards[0]?.count || 0),
          completionPercentage: totalCards[0]?.count > 0 
            ? ((uniqueOwned[0]?.count || 0) / totalCards[0].count * 100).toFixed(2)
            : 0,
        }
      }
    });
  } catch (error) {
    console.error("Get collection stats error:", error);
    res.status(500).json({ error: "Failed to get collection stats" });
  }
});

/**
 * GET /api/collection/card/:cardId
 * Get specific card details from user's collection
 */
router.get("/card/:cardId", async (req, res) => {
  try {
    const userId = req.user.id;
    const cardId = parseInt(req.params.cardId, 10);

    // Get card info
    const [cards] = await pool.execute(
      `SELECT * FROM cards WHERE card_id = ?`,
      [cardId]
    );

    if (cards.length === 0) {
      return res.status(404).json({ error: "Card not found" });
    }

    const card = cards[0];

    // Get unminted count
    const [unminted] = await pool.execute(
      `SELECT COUNT(*) as count
       FROM pack_cards pc
       JOIN user_packs up ON pc.user_pack_id = up.id
       WHERE up.user_id = ? AND pc.card_id = ? AND pc.is_minted = FALSE`,
      [userId, cardId]
    );

    // Get minted count
    const [minted] = await pool.execute(
      `SELECT quantity FROM user_nfts WHERE user_id = ? AND card_id = ?`,
      [userId, cardId]
    );

    res.json({
      success: true,
      card: {
        cardId: card.card_id,
        name: card.name,
        description: card.description,
        rarity: card.rarity,
        attackPower: card.attack_power,
        defensePower: card.defense_power,
        specialAbility: card.special_ability,
        imageUrl: card.image_url,
        metadataUri: card.metadata_uri,
      },
      ownership: {
        unmintedCount: parseInt(unminted[0]?.count || 0),
        mintedCount: parseInt(minted[0]?.quantity || 0),
        totalOwned: parseInt(unminted[0]?.count || 0) + parseInt(minted[0]?.quantity || 0),
      }
    });
  } catch (error) {
    console.error("Get card details error:", error);
    res.status(500).json({ error: "Failed to get card details" });
  }
});

module.exports = router;
