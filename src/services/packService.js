const { pool, withTransaction } = require("../config/database");
const { nftContractWithSigner, ethers, getAggressiveGasSettings } = require("../config/blockchain");
const config = require("../config");
const { rollCardRarity, getWeekNumber, getRarityIndex } = require("../utils/helpers");

/**
 * Get all available cards by rarity
 */
async function getCardsByRarity(rarity) {
  const [cards] = await pool.execute(
    "SELECT * FROM cards WHERE rarity = ? AND is_active = TRUE",
    [rarity]
  );
  return cards;
}

/**
 * Get random card of specified rarity
 */
async function getRandomCard(rarity) {
  const cards = await getCardsByRarity(rarity);
  if (cards.length === 0) {
    // Fallback to common if no cards of rarity exist
    const [commonCards] = await pool.execute(
      "SELECT * FROM cards WHERE rarity = 'common' AND is_active = TRUE"
    );
    if (commonCards.length === 0) {
      throw new Error("No cards available in database");
    }
    return commonCards[Math.floor(Math.random() * commonCards.length)];
  }
  return cards[Math.floor(Math.random() * cards.length)];
}

/**
 * Open a pack and generate cards
 */
async function openPack(userPackId) {
  return withTransaction(async (connection) => {
    // Get pack info
    const [packs] = await connection.execute(
      `SELECT up.*, pt.* 
       FROM user_packs up 
       JOIN pack_types pt ON up.pack_type_id = pt.id 
       WHERE up.id = ? AND up.is_opened = FALSE`,
      [userPackId]
    );

    if (packs.length === 0) {
      throw new Error("Pack not found or already opened");
    }

    const pack = packs[0];
    const chances = {
      common: parseFloat(pack.common_chance),
      uncommon: parseFloat(pack.uncommon_chance),
      rare: parseFloat(pack.rare_chance),
      legendary: parseFloat(pack.legendary_chance),
    };

    const cards = [];
    const cardsPerPack = pack.cards_per_pack || 3;

    // Generate cards
    for (let i = 0; i < cardsPerPack; i++) {
      const rarity = rollCardRarity(chances);
      const card = await getRandomCard(rarity);
      
      // Insert pack card
      const [result] = await connection.execute(
        `INSERT INTO pack_cards (user_pack_id, card_id, rarity) VALUES (?, ?, ?)`,
        [userPackId, card.card_id, rarity]
      );

      cards.push({
        packCardId: result.insertId,
        cardId: card.card_id,
        name: card.name,
        rarity,
        attackPower: card.attack_power,
        defensePower: card.defense_power,
        imageUrl: card.image_url,
      });
    }

    // Mark pack as opened
    await connection.execute(
      "UPDATE user_packs SET is_opened = TRUE, opened_at = NOW() WHERE id = ?",
      [userPackId]
    );

    return {
      packId: userPackId,
      packType: pack.name,
      cards,
      openedAt: new Date(),
    };
  });
}

/**
 * Claim free pack for eligible user
 */
async function claimFreePack(userId, walletAddress) {
  const { week, year } = getWeekNumber();

  return withTransaction(async (connection) => {
    // Double-check eligibility within transaction
    const [existing] = await connection.execute(
      "SELECT id FROM free_mint_history WHERE user_id = ? AND week_number = ? AND year = ?",
      [userId, week, year]
    );

    if (existing.length > 0) {
      throw new Error("Already claimed free pack this week");
    }

    // Get free pack type
    const [packTypes] = await connection.execute(
      "SELECT id FROM pack_types WHERE name = 'free'"
    );

    if (packTypes.length === 0) {
      throw new Error("Free pack type not configured");
    }

    // Create user pack
    const [packResult] = await connection.execute(
      "INSERT INTO user_packs (user_id, pack_type_id) VALUES (?, ?)",
      [userId, packTypes[0].id]
    );

    // Record free mint
    const [mintResult] = await connection.execute(
      `INSERT INTO free_mint_history (user_id, wallet_address, week_number, year, pack_id) 
       VALUES (?, ?, ?, ?, ?)`,
      [userId, walletAddress, week, year, packResult.insertId]
    );

    return {
      packId: packResult.insertId,
      mintId: mintResult.insertId,
      week,
      year,
    };
  });
}

/**
 * Purchase a pack (record in DB, actual payment verification done separately)
 */
async function purchasePack(userId, packTypeName, transactionHash, priceEth) {
  return withTransaction(async (connection) => {
    // Get pack type
    const [packTypes] = await connection.execute(
      "SELECT id FROM pack_types WHERE name = ? AND is_free = FALSE",
      [packTypeName]
    );

    if (packTypes.length === 0) {
      throw new Error("Invalid pack type");
    }

    // Create user pack
    const [result] = await connection.execute(
      `INSERT INTO user_packs (user_id, pack_type_id, purchase_transaction_hash, purchase_price_eth) 
       VALUES (?, ?, ?, ?)`,
      [userId, packTypes[0].id, transactionHash, priceEth]
    );

    // Log transaction
    await connection.execute(
      `INSERT INTO transactions_log 
       (user_id, transaction_type, transaction_hash, from_address, to_address, value_eth, status, metadata) 
       VALUES (?, 'pack_purchase', ?, '', ?, ?, 'confirmed', ?)`,
      [
        userId,
        transactionHash,
        config.treasuryWalletAddress,
        priceEth,
        JSON.stringify({ packType: packTypeName }),
      ]
    );

    return {
      packId: result.insertId,
      packType: packTypeName,
    };
  });
}

/**
 * Mint NFT card to user's wallet
 * Note: Blockchain calls are done OUTSIDE transaction to avoid connection timeout
 */
async function mintCard(userId, walletAddress, packCardId) {
  // Step 1: Validate and lock the card (quick DB operation)
  const [packCards] = await pool.execute(
    `SELECT pc.*, c.card_id as on_chain_card_id, c.rarity as card_rarity
     FROM pack_cards pc
     JOIN cards c ON pc.card_id = c.card_id
     JOIN user_packs up ON pc.user_pack_id = up.id
     WHERE pc.id = ? AND up.user_id = ? AND pc.is_minted = FALSE
     FOR UPDATE`,
    [packCardId, userId]
  );

  if (packCards.length === 0) {
    throw new Error("Card not found or already minted");
  }

  const packCard = packCards[0];
  const cardId = packCard.on_chain_card_id;
  const rarity = getRarityIndex(packCard.card_rarity);

  if (!nftContractWithSigner) {
    throw new Error("NFT contract not configured for minting");
  }

  // Step 2: Mark as "minting" to prevent double-mint (quick DB)
  await pool.execute(
    "UPDATE pack_cards SET is_minted = TRUE WHERE id = ? AND is_minted = FALSE",
    [packCardId]
  );

  // Step 3: Do blockchain mint (can take 15-60+ seconds) - NO DB connection held
  let txHash;
  try {
    const gasSettings = await getAggressiveGasSettings();
    const tx = await nftContractWithSigner.mintCard(
      walletAddress,
      cardId,
      1,
      "0x",
      gasSettings
    );

    const receipt = await tx.wait();
    txHash = receipt.hash;
  } catch (blockchainError) {
    // Rollback the is_minted flag if blockchain fails
    await pool.execute(
      "UPDATE pack_cards SET is_minted = FALSE WHERE id = ?",
      [packCardId]
    );
    throw new Error(`Blockchain mint failed: ${blockchainError.message}`);
  }

  // Step 4: Update DB with transaction hash (quick DB operation)
  await pool.execute(
    "UPDATE pack_cards SET mint_transaction_hash = ?, minted_at = NOW() WHERE id = ?",
    [txHash, packCardId]
  );

  // Update or insert user_nfts
  await pool.execute(
    `INSERT INTO user_nfts (user_id, card_id, quantity) 
     VALUES (?, ?, 1)
     ON DUPLICATE KEY UPDATE quantity = quantity + 1, last_synced_at = NOW()`,
    [userId, cardId]
  );

  // Log transaction
  await pool.execute(
    `INSERT INTO transactions_log 
     (user_id, transaction_type, transaction_hash, from_address, to_address, status, metadata) 
     VALUES (?, 'mint', ?, ?, ?, 'confirmed', ?)`,
    [
      userId,
      txHash,
      config.deployerWallet?.address || "",
      walletAddress,
      JSON.stringify({ cardId, rarity }),
    ]
  );

  return {
    success: true,
    transactionHash: txHash,
    cardId,
    rarity: packCard.card_rarity,
  };
}

/**
 * Batch mint multiple cards from a pack
 */
async function batchMintCards(userId, walletAddress, packCardIds) {
  const results = [];
  
  for (const packCardId of packCardIds) {
    try {
      const result = await mintCard(userId, walletAddress, packCardId);
      results.push(result);
    } catch (error) {
      results.push({
        success: false,
        packCardId,
        error: error.message,
      });
    }
  }
  
  return results;
}

/**
 * Get user's packs
 */
async function getUserPacks(userId, includeOpened = false) {
  const query = includeOpened
    ? `SELECT up.*, pt.name as pack_type, pt.description 
       FROM user_packs up 
       JOIN pack_types pt ON up.pack_type_id = pt.id 
       WHERE up.user_id = ? 
       ORDER BY up.purchased_at DESC`
    : `SELECT up.*, pt.name as pack_type, pt.description 
       FROM user_packs up 
       JOIN pack_types pt ON up.pack_type_id = pt.id 
       WHERE up.user_id = ? AND up.is_opened = FALSE 
       ORDER BY up.purchased_at DESC`;

  const [packs] = await pool.execute(query, [userId]);
  return packs;
}

/**
 * Get pack contents (revealed cards)
 */
async function getPackContents(userPackId, userId) {
  const [cards] = await pool.execute(
    `SELECT pc.*, c.name, c.attack_power, c.defense_power, c.image_url, c.metadata_uri
     FROM pack_cards pc
     JOIN cards c ON pc.card_id = c.card_id
     JOIN user_packs up ON pc.user_pack_id = up.id
     WHERE pc.user_pack_id = ? AND up.user_id = ?`,
    [userPackId, userId]
  );
  return cards;
}

/**
 * Get pack types for shop
 */
async function getPackTypes() {
  const [packTypes] = await pool.execute(
    "SELECT * FROM pack_types WHERE is_active = TRUE ORDER BY price_eth ASC"
  );
  return packTypes;
}

module.exports = {
  getCardsByRarity,
  getRandomCard,
  openPack,
  claimFreePack,
  purchasePack,
  mintCard,
  batchMintCards,
  getUserPacks,
  getPackContents,
  getPackTypes,
};
