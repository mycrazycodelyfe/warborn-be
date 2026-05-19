const { pool, withTransaction } = require("../config/database");
const {
  getNFTContractWithTreasury,
  nftContract,
  treasuryWallet,
  provider,
  ethers,
  getAggressiveGasSettings,
} = require("../config/blockchain");
const config = require("../config");
const { calculatePlatformFee, normalizeAddress } = require("../utils/helpers");

/**
 * List NFT for sale on marketplace
 */
async function createListing(userId, walletAddress, cardId, quantity, priceEth) {
  // Verify user owns the NFT
  if (!nftContract) {
    throw new Error("NFT contract not configured");
  }

  const balance = await nftContract.balanceOf(walletAddress, cardId);
  if (Number(balance) < quantity) {
    throw new Error("Insufficient NFT balance");
  }

  return withTransaction(async (connection) => {
    // Create listing in pending state
    const [result] = await connection.execute(
      `INSERT INTO marketplace_listings 
       (seller_id, card_id, quantity, price_eth, status) 
       VALUES (?, ?, ?, ?, 'active')`,
      [userId, cardId, quantity, priceEth]
    );

    return {
      listingId: result.insertId,
      cardId,
      quantity,
      priceEth,
      status: "active",
      message: "Listing created. Please transfer NFT to treasury wallet to activate.",
      treasuryWallet: config.treasuryWalletAddress,
    };
  });
}

/**
 * Confirm NFT transfer to treasury (called after user transfers NFT)
 */
async function confirmListingTransfer(listingId, transactionHash) {
  const [listings] = await pool.execute(
    "SELECT * FROM marketplace_listings WHERE id = ? AND status = 'active'",
    [listingId]
  );

  if (listings.length === 0) {
    throw new Error("Listing not found");
  }

  await pool.execute(
    "UPDATE marketplace_listings SET transfer_to_treasury_tx = ? WHERE id = ?",
    [transactionHash, listingId]
  );

  return { success: true, listingId };
}

/**
 * Cancel listing and return NFT to seller
 */
async function cancelListing(listingId, userId) {
  return withTransaction(async (connection) => {
    // Get listing
    const [listings] = await connection.execute(
      "SELECT * FROM marketplace_listings WHERE id = ? AND seller_id = ? AND status = 'active'",
      [listingId, userId]
    );

    if (listings.length === 0) {
      throw new Error("Listing not found or already sold/cancelled");
    }

    const listing = listings[0];

    // Get seller wallet
    const [users] = await connection.execute(
      "SELECT wallet_address FROM users WHERE id = ?",
      [userId]
    );

    if (users.length === 0) {
      throw new Error("User not found");
    }

    const sellerWallet = users[0].wallet_address;
    let transferTxHash = null;

    // Transfer NFT back to seller if it was transferred to treasury
    if (listing.transfer_to_treasury_tx) {
      const nftContractTreasury = getNFTContractWithTreasury();
      if (!nftContractTreasury) {
        throw new Error("Treasury wallet not configured");
      }

      const gasSettings = await getAggressiveGasSettings();
      const tx = await nftContractTreasury.safeTransferFrom(
        config.treasuryWalletAddress,
        sellerWallet,
        listing.card_id,
        listing.quantity,
        "0x",
        gasSettings
      );

      const receipt = await tx.wait();
      transferTxHash = receipt.hash;
    }

    // Update listing status
    await connection.execute(
      "UPDATE marketplace_listings SET status = 'cancelled', cancelled_at = NOW() WHERE id = ?",
      [listingId]
    );

    // Update user_nfts
    await connection.execute(
      `INSERT INTO user_nfts (user_id, card_id, quantity) 
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + ?`,
      [userId, listing.card_id, listing.quantity, listing.quantity]
    );

    return {
      success: true,
      listingId,
      transferTxHash,
    };
  });
}

/**
 * Buy NFT from marketplace
 */
async function buyListing(listingId, buyerId, buyerWallet, paymentTxHash) {
  return withTransaction(async (connection) => {
    // Get listing
    const [listings] = await connection.execute(
      "SELECT ml.*, u.wallet_address as seller_wallet FROM marketplace_listings ml JOIN users u ON ml.seller_id = u.id WHERE ml.id = ? AND ml.status = 'active'",
      [listingId]
    );

    if (listings.length === 0) {
      throw new Error("Listing not found or not available");
    }

    const listing = listings[0];

    // Can't buy own listing
    if (listing.seller_id === buyerId) {
      throw new Error("Cannot buy your own listing");
    }

    // Verify payment transaction (basic check)
    if (paymentTxHash) {
      const tx = await provider.getTransaction(paymentTxHash);
      if (!tx) {
        throw new Error("Payment transaction not found");
      }

      const receipt = await provider.getTransactionReceipt(paymentTxHash);
      if (!receipt || receipt.status !== 1) {
        throw new Error("Payment transaction failed");
      }

      // Verify payment amount and recipient
      const expectedValue = ethers.parseEther(listing.price_eth.toString());
      if (tx.value < expectedValue) {
        throw new Error("Insufficient payment amount");
      }

      if (normalizeAddress(tx.to) !== normalizeAddress(config.treasuryWalletAddress)) {
        throw new Error("Payment sent to wrong address");
      }
    }

    // Calculate fees
    const { fee, sellerReceives } = calculatePlatformFee(
      parseFloat(listing.price_eth),
      config.game.marketplaceFeePercentage
    );

    // Transfer NFT to buyer
    const nftContractTreasury = getNFTContractWithTreasury();
    if (!nftContractTreasury) {
      throw new Error("Treasury wallet not configured");
    }

    const gasSettings = await getAggressiveGasSettings();
    const nftTx = await nftContractTreasury.safeTransferFrom(
      config.treasuryWalletAddress,
      buyerWallet,
      listing.card_id,
      listing.quantity,
      "0x",
      gasSettings
    );

    const nftReceipt = await nftTx.wait();
    const nftTxHash = nftReceipt.hash;

    // Send ETH to seller (minus fee)
    const sellerPayment = ethers.parseEther(sellerReceives.toString());
    const payoutTx = await treasuryWallet.sendTransaction({
      to: listing.seller_wallet,
      value: sellerPayment,
      ...gasSettings,
    });

    const payoutReceipt = await payoutTx.wait();
    const payoutTxHash = payoutReceipt.hash;

    // Update listing
    await connection.execute(
      "UPDATE marketplace_listings SET status = 'sold', sold_at = NOW() WHERE id = ?",
      [listingId]
    );

    // Record sale
    await connection.execute(
      `INSERT INTO marketplace_sales 
       (listing_id, seller_id, buyer_id, card_id, quantity, sale_price_eth, 
        platform_fee_eth, seller_received_eth, buyer_payment_tx, seller_payout_tx, nft_transfer_tx) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        listingId,
        listing.seller_id,
        buyerId,
        listing.card_id,
        listing.quantity,
        listing.price_eth,
        fee,
        sellerReceives,
        paymentTxHash,
        payoutTxHash,
        nftTxHash,
      ]
    );

    // Update buyer's NFT inventory
    await connection.execute(
      `INSERT INTO user_nfts (user_id, card_id, quantity) 
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + ?, last_synced_at = NOW()`,
      [buyerId, listing.card_id, listing.quantity, listing.quantity]
    );

    // Log transactions
    await connection.execute(
      `INSERT INTO transactions_log 
       (user_id, transaction_type, transaction_hash, from_address, to_address, value_eth, status) 
       VALUES (?, 'marketplace_buy', ?, ?, ?, ?, 'confirmed')`,
      [buyerId, paymentTxHash, buyerWallet, config.treasuryWalletAddress, listing.price_eth]
    );

    await connection.execute(
      `INSERT INTO transactions_log 
       (user_id, transaction_type, transaction_hash, from_address, to_address, value_eth, status) 
       VALUES (?, 'payout', ?, ?, ?, ?, 'confirmed')`,
      [listing.seller_id, payoutTxHash, config.treasuryWalletAddress, listing.seller_wallet, sellerReceives]
    );

    return {
      success: true,
      listingId,
      cardId: listing.card_id,
      quantity: listing.quantity,
      priceEth: listing.price_eth,
      platformFee: fee,
      sellerReceived: sellerReceives,
      nftTransferTx: nftTxHash,
      sellerPayoutTx: payoutTxHash,
    };
  });
}

/**
 * Get active marketplace listings
 */
async function getListings(filters = {}) {
  let query = `
    SELECT ml.*, c.name, c.rarity, c.attack_power, c.defense_power, c.image_url,
           u.username as seller_username, u.wallet_address as seller_wallet
    FROM marketplace_listings ml
    JOIN cards c ON ml.card_id = c.card_id
    JOIN users u ON ml.seller_id = u.id
    WHERE ml.status = 'active'
  `;
  const params = [];

  if (filters.rarity) {
    query += " AND c.rarity = ?";
    params.push(filters.rarity);
  }

  if (filters.minPrice) {
    query += " AND ml.price_eth >= ?";
    params.push(filters.minPrice);
  }

  if (filters.maxPrice) {
    query += " AND ml.price_eth <= ?";
    params.push(filters.maxPrice);
  }

  if (filters.cardId) {
    query += " AND ml.card_id = ?";
    params.push(filters.cardId);
  }

  query += " ORDER BY ml.listed_at DESC";

  if (filters.limit) {
    query += " LIMIT ?";
    params.push(parseInt(filters.limit, 10));
  }

  if (filters.offset) {
    query += " OFFSET ?";
    params.push(parseInt(filters.offset, 10));
  }

  const [listings] = await pool.execute(query, params);
  return listings;
}

/**
 * Get user's listings
 */
async function getUserListings(userId, status = null) {
  let query = `
    SELECT ml.*, c.name, c.rarity, c.attack_power, c.defense_power, c.image_url
    FROM marketplace_listings ml
    JOIN cards c ON ml.card_id = c.card_id
    WHERE ml.seller_id = ?
  `;
  const params = [userId];

  if (status) {
    query += " AND ml.status = ?";
    params.push(status);
  }

  query += " ORDER BY ml.listed_at DESC";

  const [listings] = await pool.execute(query, params);
  return listings;
}

/**
 * Get user's purchase history
 */
async function getUserPurchases(userId) {
  const [purchases] = await pool.execute(
    `SELECT ms.*, c.name, c.rarity, c.image_url
     FROM marketplace_sales ms
     JOIN cards c ON ms.card_id = c.card_id
     WHERE ms.buyer_id = ?
     ORDER BY ms.completed_at DESC`,
    [userId]
  );
  return purchases;
}

/**
 * Get user's sales history
 */
async function getUserSales(userId) {
  const [sales] = await pool.execute(
    `SELECT ms.*, c.name, c.rarity, c.image_url
     FROM marketplace_sales ms
     JOIN cards c ON ms.card_id = c.card_id
     WHERE ms.seller_id = ?
     ORDER BY ms.completed_at DESC`,
    [userId]
  );
  return sales;
}

module.exports = {
  createListing,
  confirmListingTransfer,
  cancelListing,
  buyListing,
  getListings,
  getUserListings,
  getUserPurchases,
  getUserSales,
};
