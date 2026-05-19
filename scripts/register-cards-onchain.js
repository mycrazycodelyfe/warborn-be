/**
 * Register Cards On-Chain Script
 * 
 * This script calls createCard() on the smart contract for each card in the database.
 * Must be run AFTER seed scripts and BEFORE users can mint.
 * 
 * Usage: node scripts/register-cards-onchain.js
 */

require("dotenv").config();
const { ethers } = require("ethers");
const mysql = require("mysql2/promise");
const config = require("../src/config");

// Rarity mapping (must match smart contract enum)
const RARITY_MAP = {
  common: 0,
  uncommon: 1,
  rare: 2,
  legendary: 3,
};

// Minimal ABI for createCard
const NFT_ABI = [
  {
    inputs: [
      { internalType: "uint256", name: "cardId", type: "uint256" },
      { internalType: "uint8", name: "rarity", type: "uint8" },
      { internalType: "string", name: "tokenUri", type: "string" },
    ],
    name: "createCard",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "cards",
    outputs: [
      { internalType: "uint8", name: "rarity", type: "uint8" },
      { internalType: "bool", name: "exists", type: "bool" },
      { internalType: "string", name: "tokenUri", type: "string" },
    ],
    stateMutability: "view",
    type: "function",
  },
];

async function main() {
  console.log("===========================================");
  console.log("  Register Cards On-Chain Script");
  console.log("===========================================\n");

  // Validate config
  if (!config.rpcUrl) {
    throw new Error("QUICKNODE_RPC_TESTNET (or MAINNET) not set in .env");
  }
  if (!config.nftContractAddress) {
    throw new Error("NFT_CONTRACT_ADDRESS_TESTNET (or MAINNET) not set in .env");
  }
  if (!config.deployerPrivateKey) {
    throw new Error("DEPLOYER_PRIVATE_KEY not set in .env");
  }

  console.log("Network:", config.network);
  console.log("Chain ID:", config.chainId);
  console.log("Contract:", config.nftContractAddress);
  console.log("");

  // Connect to blockchain
  const provider = new ethers.JsonRpcProvider(config.rpcUrl);
  const wallet = new ethers.Wallet(config.deployerPrivateKey, provider);
  const nftContract = new ethers.Contract(config.nftContractAddress, NFT_ABI, wallet);

  console.log("Deployer address:", wallet.address);
  const balance = await provider.getBalance(wallet.address);
  console.log("Deployer balance:", ethers.formatEther(balance), "ETH\n");

  // Connect to database
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
  });
  console.log("Connected to database\n");

  try {
    // Get all cards from database
    const [cards] = await connection.execute(
      `SELECT card_id, name, rarity, metadata_uri FROM cards WHERE is_active = true ORDER BY card_id`
    );

    console.log(`Found ${cards.length} cards to register\n`);

    let registered = 0;
    let skipped = 0;
    let failed = 0;

    for (const card of cards) {
      const cardId = card.card_id;
      const rarity = RARITY_MAP[card.rarity];
      const tokenUri = card.metadata_uri;

      if (rarity === undefined) {
        console.log(`[SKIP] Card #${cardId} "${card.name}" - Unknown rarity: ${card.rarity}`);
        skipped++;
        continue;
      }

      // Check if card already exists on-chain
      try {
        const cardInfo = await nftContract.cards(cardId);
        if (cardInfo.exists) {
          console.log(`[SKIP] Card #${cardId} "${card.name}" - Already registered on-chain`);
          skipped++;
          continue;
        }
      } catch (e) {
        // Card doesn't exist, proceed to create
      }

      // Create card on-chain with aggressive gas
      console.log(`[REGISTER] Card #${cardId} "${card.name}" (${card.rarity})...`);
      
      try {
        // Get current gas prices and add premium for faster confirmation
        const feeData = await provider.getFeeData();
        
        // Aggressive gas: 50% higher than current for fast confirmation
        const maxFeePerGas = feeData.maxFeePerGas * 150n / 100n;
        const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas * 200n / 100n; // 2x priority fee
        
        console.log(`  Gas: maxFee=${ethers.formatUnits(maxFeePerGas, 'gwei')} gwei, priority=${ethers.formatUnits(maxPriorityFeePerGas, 'gwei')} gwei`);
        
        const tx = await nftContract.createCard(cardId, rarity, tokenUri, {
          maxFeePerGas,
          maxPriorityFeePerGas,
        });
        console.log(`  TX: ${tx.hash}`);
        
        const receipt = await tx.wait();
        console.log(`  Confirmed in block ${receipt.blockNumber}`);
        
        registered++;
      } catch (error) {
        console.log(`  [FAILED] ${error.message}`);
        failed++;
      }

      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log("\n===========================================");
    console.log("  Summary");
    console.log("===========================================");
    console.log(`Registered: ${registered}`);
    console.log(`Skipped:    ${skipped}`);
    console.log(`Failed:     ${failed}`);
    console.log(`Total:      ${cards.length}`);

  } finally {
    await connection.end();
  }
}

main()
  .then(() => {
    console.log("\nDone!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\nFatal error:", error);
    process.exit(1);
  });
