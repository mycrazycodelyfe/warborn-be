const { pool } = require("../config/database");
const {
  warTokenContract,
  nftContract,
  provider,
  ethers,
} = require("../config/blockchain");
const config = require("../config");
const { normalizeAddress, getWeekNumber } = require("../utils/helpers");

/**
 * Get user's $WAR token balance
 */
async function getWarBalance(walletAddress) {
  if (!warTokenContract) {
    throw new Error("WAR token contract not configured");
  }

  const balance = await warTokenContract.balanceOf(walletAddress);
  const decimals = await warTokenContract.decimals();
  
  return {
    raw: balance.toString(),
    formatted: ethers.formatUnits(balance, decimals),
    decimals: Number(decimals),
  };
}

/**
 * Check if user holds 0.1%+ of $WAR supply
 */
async function checkWarHolding(walletAddress) {
  const balance = await getWarBalance(walletAddress);
  const totalSupply = await warTokenContract.totalSupply();
  const decimals = await warTokenContract.decimals();
  
  const balanceBigInt = BigInt(balance.raw);
  const totalSupplyBigInt = BigInt(totalSupply.toString());
  
  // Calculate 0.1% threshold
  const thresholdPercentage = config.game.freeMintThresholdPercentage;
  const threshold = (totalSupplyBigInt * BigInt(Math.floor(thresholdPercentage * 1000))) / BigInt(100000);
  
  const meetsThreshold = balanceBigInt >= threshold;
  
  return {
    balance: balance.formatted,
    totalSupply: ethers.formatUnits(totalSupply, decimals),
    threshold: ethers.formatUnits(threshold, decimals),
    thresholdPercentage,
    meetsThreshold,
  };
}

/**
 * Check if wallet has minted this week
 */
async function hasUserMintedThisWeek(userId) {
  const { week, year } = getWeekNumber();
  
  const [rows] = await pool.execute(
    "SELECT id FROM free_mint_history WHERE user_id = ? AND week_number = ? AND year = ?",
    [userId, week, year]
  );
  
  return rows.length > 0;
}

/**
 * Check for exploitative transfer patterns
 * Returns true if the wallet received $WAR from a wallet that already minted
 */
async function checkExploitTransfers(walletAddress) {
  const normalizedAddress = normalizeAddress(walletAddress);
  const { week, year } = getWeekNumber();
  
  // Get wallets that transferred $WAR to this user
  const [transfers] = await pool.execute(
    `SELECT DISTINCT lw.source_wallet 
     FROM linked_wallets lw
     WHERE lw.linked_wallet = ? AND lw.link_type = 'transfer_in'`,
    [normalizedAddress]
  );
  
  if (transfers.length === 0) {
    return { isExploit: false, linkedWallets: [] };
  }
  
  // Check if any of those source wallets already minted this week
  const sourceWallets = transfers.map((t) => t.source_wallet);
  const placeholders = sourceWallets.map(() => "?").join(",");
  
  const [minters] = await pool.execute(
    `SELECT DISTINCT fmh.wallet_address 
     FROM free_mint_history fmh
     WHERE fmh.wallet_address IN (${placeholders}) 
     AND fmh.week_number = ? AND fmh.year = ?`,
    [...sourceWallets, week, year]
  );
  
  const isExploit = minters.length > 0;
  
  return {
    isExploit,
    linkedWallets: minters.map((m) => m.wallet_address),
    message: isExploit
      ? "Tokens received from wallet(s) that already minted this week"
      : null,
  };
}

/**
 * Full eligibility check for free mint
 */
async function checkFreeMintEligibility(userId, walletAddress) {
  const normalizedAddress = normalizeAddress(walletAddress);
  
  // Check 1: Does user hold enough $WAR?
  const holdingCheck = await checkWarHolding(normalizedAddress);
  if (!holdingCheck.meetsThreshold) {
    return {
      eligible: false,
      reason: "INSUFFICIENT_BALANCE",
      message: `You need to hold at least ${holdingCheck.thresholdPercentage}% of $WAR supply`,
      details: holdingCheck,
    };
  }
  
  // Check 2: Has user already minted this week?
  const hasMinted = await hasUserMintedThisWeek(userId);
  if (hasMinted) {
    const { week, year } = getWeekNumber();
    return {
      eligible: false,
      reason: "ALREADY_MINTED",
      message: "You have already claimed your free pack this week",
      details: { week, year },
    };
  }
  
  // Check 3: Anti-exploit - check for suspicious transfers
  const exploitCheck = await checkExploitTransfers(normalizedAddress);
  if (exploitCheck.isExploit) {
    return {
      eligible: false,
      reason: "EXPLOIT_DETECTED",
      message: exploitCheck.message,
      details: { linkedWallets: exploitCheck.linkedWallets },
    };
  }
  
  // All checks passed
  return {
    eligible: true,
    reason: null,
    message: "You are eligible for a free pack!",
    details: {
      warBalance: holdingCheck.balance,
      threshold: holdingCheck.threshold,
    },
  };
}

/**
 * Sync $WAR token transfers from blockchain
 * Should be run periodically to update linked_wallets table
 */
async function syncWarTransfers() {
  if (!warTokenContract) {
    console.log("WAR token contract not configured, skipping sync");
    return;
  }

  try {
    // Get last synced block
    const [configRows] = await pool.execute(
      "SELECT config_value FROM system_config WHERE config_key = 'last_war_sync_block'"
    );
    
    let fromBlock = parseInt(configRows[0]?.config_value || "0", 10);
    const currentBlock = await provider.getBlockNumber();
    
    // Don't sync more than 10000 blocks at once
    const toBlock = Math.min(fromBlock + 10000, currentBlock);
    
    if (fromBlock >= toBlock) {
      return;
    }

    console.log(`Syncing $WAR transfers from block ${fromBlock} to ${toBlock}`);
    
    // Query Transfer events
    const transferFilter = warTokenContract.filters.Transfer();
    const events = await warTokenContract.queryFilter(transferFilter, fromBlock, toBlock);
    
    for (const event of events) {
      const from = normalizeAddress(event.args[0]);
      const to = normalizeAddress(event.args[1]);
      const amount = event.args[2].toString();
      const txHash = event.transactionHash;
      const blockNumber = event.blockNumber;
      
      // Skip zero address (mints)
      if (from === "0x0000000000000000000000000000000000000000") continue;
      
      // Record transfer
      await pool.execute(
        `INSERT IGNORE INTO war_token_transfers 
         (from_address, to_address, amount, transaction_hash, block_number) 
         VALUES (?, ?, ?, ?, ?)`,
        [from, to, amount, txHash, blockNumber]
      );
      
      // Update linked wallets
      await pool.execute(
        `INSERT INTO linked_wallets (source_wallet, linked_wallet, link_type, total_transfers)
         VALUES (?, ?, 'transfer_out', 1)
         ON DUPLICATE KEY UPDATE 
           total_transfers = total_transfers + 1,
           last_transfer_at = NOW()`,
        [from, to]
      );
      
      await pool.execute(
        `INSERT INTO linked_wallets (source_wallet, linked_wallet, link_type, total_transfers)
         VALUES (?, ?, 'transfer_in', 1)
         ON DUPLICATE KEY UPDATE 
           total_transfers = total_transfers + 1,
           last_transfer_at = NOW()`,
        [to, from]
      );
    }
    
    // Update last synced block
    await pool.execute(
      `UPDATE system_config SET config_value = ? WHERE config_key = 'last_war_sync_block'`,
      [toBlock.toString()]
    );
    
    console.log(`Synced ${events.length} $WAR transfers`);
  } catch (error) {
    console.error("Error syncing WAR transfers:", error.message);
  }
}

/**
 * Get user's NFT balance for a specific card
 */
async function getNFTBalance(walletAddress, cardId) {
  if (!nftContract) {
    throw new Error("NFT contract not configured");
  }
  
  const balance = await nftContract.balanceOf(walletAddress, cardId);
  return Number(balance);
}

/**
 * Get user's NFT balances for multiple cards
 */
async function getNFTBalanceBatch(walletAddress, cardIds) {
  if (!nftContract) {
    throw new Error("NFT contract not configured");
  }
  
  const addresses = cardIds.map(() => walletAddress);
  const balances = await nftContract.balanceOfBatch(addresses, cardIds);
  
  return cardIds.map((cardId, index) => ({
    cardId,
    balance: Number(balances[index]),
  }));
}

/**
 * Verify a pack purchase transaction on-chain
 * Checks that the transaction:
 * 1. Exists and is confirmed
 * 2. Was sent TO the treasury wallet
 * 3. Has the correct ETH value for the pack type
 * 4. Was sent FROM the user's wallet
 */
async function verifyPackPurchaseTransaction(transactionHash, expectedFromAddress, expectedValueEth) {
  if (!provider) {
    throw new Error("Blockchain provider not configured");
  }

  // Get transaction receipt (confirms it's mined)
  const receipt = await provider.getTransactionReceipt(transactionHash);
  if (!receipt) {
    throw new Error("Transaction not found or not yet confirmed");
  }

  if (receipt.status !== 1) {
    throw new Error("Transaction failed on-chain");
  }

  // Get full transaction details
  const tx = await provider.getTransaction(transactionHash);
  if (!tx) {
    throw new Error("Transaction details not found");
  }

  // Verify recipient is treasury
  const treasuryAddress = normalizeAddress(config.treasuryWalletAddress);
  const txTo = normalizeAddress(tx.to);
  
  if (txTo !== treasuryAddress) {
    throw new Error(`Invalid recipient. Expected treasury ${treasuryAddress}, got ${txTo}`);
  }

  // Verify sender is the user
  const txFrom = normalizeAddress(tx.from);
  const expectedFrom = normalizeAddress(expectedFromAddress);
  
  if (txFrom !== expectedFrom) {
    throw new Error(`Transaction not from user's wallet. Expected ${expectedFrom}, got ${txFrom}`);
  }

  // Verify ETH value (with small tolerance for gas fluctuations)
  const txValueEth = parseFloat(ethers.formatEther(tx.value));
  const tolerance = 0.0001; // Allow tiny variance
  
  if (Math.abs(txValueEth - expectedValueEth) > tolerance) {
    throw new Error(`Invalid payment amount. Expected ${expectedValueEth} ETH, got ${txValueEth} ETH`);
  }

  // Check transaction isn't too old (within last 1 hour)
  const block = await provider.getBlock(receipt.blockNumber);
  const txTimestamp = block.timestamp;
  const now = Math.floor(Date.now() / 1000);
  const maxAge = 3600; // 1 hour
  
  if (now - txTimestamp > maxAge) {
    throw new Error("Transaction is too old. Please make a new payment.");
  }

  return {
    verified: true,
    from: txFrom,
    to: txTo,
    value: txValueEth,
    blockNumber: receipt.blockNumber,
    timestamp: txTimestamp,
  };
}

/**
 * Check if a transaction hash has already been used for a purchase
 */
async function isTransactionHashUsed(transactionHash) {
  const [rows] = await pool.execute(
    "SELECT id FROM user_packs WHERE purchase_transaction_hash = ?",
    [transactionHash]
  );
  return rows.length > 0;
}

module.exports = {
  getWarBalance,
  checkWarHolding,
  hasUserMintedThisWeek,
  checkExploitTransfers,
  checkFreeMintEligibility,
  syncWarTransfers,
  getNFTBalance,
  getNFTBalanceBatch,
  verifyPackPurchaseTransaction,
  isTransactionHashUsed,
};
