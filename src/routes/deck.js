const express = require("express");
const { pool } = require("../config/database");

const router = express.Router();

/**
 * GET /api/deck/my-decks
 * Get user's decks
 */
router.get("/my-decks", async (req, res) => {
  try {
    const [decks] = await pool.execute(
      `SELECT ud.*, 
              c1.name as card1_name, c1.rarity as card1_rarity, c1.attack_power as card1_atk, c1.defense_power as card1_def, c1.image_url as card1_img,
              c2.name as card2_name, c2.rarity as card2_rarity, c2.attack_power as card2_atk, c2.defense_power as card2_def, c2.image_url as card2_img,
              c3.name as card3_name, c3.rarity as card3_rarity, c3.attack_power as card3_atk, c3.defense_power as card3_def, c3.image_url as card3_img
       FROM user_decks ud
       LEFT JOIN cards c1 ON ud.card_1_id = c1.card_id
       LEFT JOIN cards c2 ON ud.card_2_id = c2.card_id
       LEFT JOIN cards c3 ON ud.card_3_id = c3.card_id
       WHERE ud.user_id = ?
       ORDER BY ud.is_active DESC, ud.created_at DESC`,
      [req.user.id]
    );

    res.json({
      decks: decks.map((d) => ({
        id: d.id,
        name: d.name,
        isActive: d.is_active === 1,
        cards: [
          {
            cardId: d.card_1_id,
            name: d.card1_name,
            rarity: d.card1_rarity,
            attack: d.card1_atk,
            defense: d.card1_def,
            imageUrl: d.card1_img,
          },
          {
            cardId: d.card_2_id,
            name: d.card2_name,
            rarity: d.card2_rarity,
            attack: d.card2_atk,
            defense: d.card2_def,
            imageUrl: d.card2_img,
          },
          {
            cardId: d.card_3_id,
            name: d.card3_name,
            rarity: d.card3_rarity,
            attack: d.card3_atk,
            defense: d.card3_def,
            imageUrl: d.card3_img,
          },
        ],
        totalAttack: (d.card1_atk || 0) + (d.card2_atk || 0) + (d.card3_atk || 0),
        totalDefense: (d.card1_def || 0) + (d.card2_def || 0) + (d.card3_def || 0),
        createdAt: d.created_at,
      })),
    });
  } catch (error) {
    console.error("Get decks error:", error);
    res.status(500).json({ error: "Failed to get decks" });
  }
});

/**
 * POST /api/deck/create
 * Create a new deck
 */
router.post("/create", async (req, res) => {
  try {
    const { name, cardIds } = req.body;

    if (!name || !cardIds || cardIds.length !== 3) {
      return res.status(400).json({ error: "name and exactly 3 cardIds required" });
    }

    // Verify user owns all cards
    const [nfts] = await pool.execute(
      `SELECT card_id, quantity FROM user_nfts 
       WHERE user_id = ? AND card_id IN (?, ?, ?) AND quantity > 0`,
      [req.user.id, ...cardIds]
    );

    if (nfts.length < 3) {
      return res.status(400).json({ error: "You don't own all selected cards" });
    }

    // Verify cards exist
    const [cards] = await pool.execute(
      "SELECT card_id FROM cards WHERE card_id IN (?, ?, ?)",
      cardIds
    );

    if (cards.length < 3) {
      return res.status(400).json({ error: "One or more cards don't exist" });
    }

    // Create deck
    const [result] = await pool.execute(
      `INSERT INTO user_decks (user_id, name, card_1_id, card_2_id, card_3_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, name, cardIds[0], cardIds[1], cardIds[2]]
    );

    res.json({
      success: true,
      message: "Deck created",
      deckId: result.insertId,
    });
  } catch (error) {
    console.error("Create deck error:", error);
    res.status(500).json({ error: "Failed to create deck" });
  }
});

/**
 * PUT /api/deck/:deckId
 * Update a deck
 */
router.put("/:deckId", async (req, res) => {
  try {
    const deckId = parseInt(req.params.deckId, 10);
    const { name, cardIds } = req.body;

    // Verify deck belongs to user
    const [decks] = await pool.execute(
      "SELECT * FROM user_decks WHERE id = ? AND user_id = ?",
      [deckId, req.user.id]
    );

    if (decks.length === 0) {
      return res.status(404).json({ error: "Deck not found" });
    }

    if (cardIds && cardIds.length !== 3) {
      return res.status(400).json({ error: "Exactly 3 cardIds required" });
    }

    if (cardIds) {
      // Verify user owns all cards
      const [nfts] = await pool.execute(
        `SELECT card_id, quantity FROM user_nfts 
         WHERE user_id = ? AND card_id IN (?, ?, ?) AND quantity > 0`,
        [req.user.id, ...cardIds]
      );

      if (nfts.length < 3) {
        return res.status(400).json({ error: "You don't own all selected cards" });
      }
    }

    // Update deck
    if (cardIds) {
      await pool.execute(
        `UPDATE user_decks SET 
         name = COALESCE(?, name), 
         card_1_id = ?, card_2_id = ?, card_3_id = ?
         WHERE id = ?`,
        [name, cardIds[0], cardIds[1], cardIds[2], deckId]
      );
    } else {
      await pool.execute(
        "UPDATE user_decks SET name = ? WHERE id = ?",
        [name, deckId]
      );
    }

    res.json({
      success: true,
      message: "Deck updated",
    });
  } catch (error) {
    console.error("Update deck error:", error);
    res.status(500).json({ error: "Failed to update deck" });
  }
});

/**
 * DELETE /api/deck/:deckId
 * Delete a deck
 */
router.delete("/:deckId", async (req, res) => {
  try {
    const deckId = parseInt(req.params.deckId, 10);

    const [result] = await pool.execute(
      "DELETE FROM user_decks WHERE id = ? AND user_id = ?",
      [deckId, req.user.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Deck not found" });
    }

    res.json({
      success: true,
      message: "Deck deleted",
    });
  } catch (error) {
    console.error("Delete deck error:", error);
    res.status(500).json({ error: "Failed to delete deck" });
  }
});

/**
 * POST /api/deck/:deckId/set-active
 * Set a deck as active
 */
router.post("/:deckId/set-active", async (req, res) => {
  try {
    const deckId = parseInt(req.params.deckId, 10);

    // Verify deck belongs to user
    const [decks] = await pool.execute(
      "SELECT * FROM user_decks WHERE id = ? AND user_id = ?",
      [deckId, req.user.id]
    );

    if (decks.length === 0) {
      return res.status(404).json({ error: "Deck not found" });
    }

    // Deactivate all other decks
    await pool.execute(
      "UPDATE user_decks SET is_active = FALSE WHERE user_id = ?",
      [req.user.id]
    );

    // Activate this deck
    await pool.execute(
      "UPDATE user_decks SET is_active = TRUE WHERE id = ?",
      [deckId]
    );

    res.json({
      success: true,
      message: "Deck set as active",
    });
  } catch (error) {
    console.error("Set active deck error:", error);
    res.status(500).json({ error: "Failed to set active deck" });
  }
});

module.exports = router;
