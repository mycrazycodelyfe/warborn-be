require("dotenv").config();

const config = {
  // Server
  nodeEnv: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT, 10) || 3001,
  
  // CORS
  corsOrigins: process.env.CORS_ORIGINS 
    ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
    : ['http://localhost:3000', 'http://localhost:5173'],

  // Network Configuration
  network: process.env.NETWORK || "testnet",
  isMainnet: process.env.NETWORK === "mainnet",

  // Get the appropriate RPC URL based on network
  get rpcUrl() {
    return this.isMainnet
      ? process.env.QUICKNODE_RPC_MAINNET
      : process.env.QUICKNODE_RPC_TESTNET;
  },

  // Get the appropriate chain ID
  get chainId() {
    return this.isMainnet
      ? parseInt(process.env.CHAIN_ID_MAINNET, 10) || 8453
      : parseInt(process.env.CHAIN_ID_TESTNET, 10) || 84532;
  },

  // Get the appropriate NFT contract address
  get nftContractAddress() {
    return this.isMainnet
      ? process.env.NFT_CONTRACT_ADDRESS_MAINNET
      : process.env.NFT_CONTRACT_ADDRESS_TESTNET;
  },

  // Get the appropriate WAR token address
  get warTokenAddress() {
    return this.isMainnet
      ? process.env.WAR_TOKEN_ADDRESS_MAINNET
      : process.env.WAR_TOKEN_ADDRESS_TESTNET;
  },

  // Wallet Configuration
  deployerPrivateKey: process.env.DEPLOYER_PRIVATE_KEY,
  treasuryWalletAddress: process.env.TREASURY_WALLET_ADDRESS,
  treasuryPrivateKey: process.env.TREASURY_PRIVATE_KEY,
  bettingWalletAddress: process.env.BETTING_WALLET_ADDRESS,
  bettingWalletPrivateKey: process.env.BETTING_WALLET_PRIVATE_KEY,

  // Database Configuration
  db: {
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "warborn",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  },

  // Redis Configuration
  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB, 10) || 0,
  },

  // Privy Authentication
  privy: {
    appId: process.env.PRIVY_APP_ID,
    appSecret: process.env.PRIVY_APP_SECRET,
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET || "change-this-secret-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },

  // Game Configuration
  game: {
    freeMintThresholdPercentage: parseFloat(process.env.FREE_MINT_THRESHOLD_PERCENTAGE) || 0.1,
    warTotalSupply: BigInt(process.env.WAR_TOTAL_SUPPLY || "1000000000"),
    freeMintCooldownDays: parseInt(process.env.FREE_MINT_COOLDOWN_DAYS, 10) || 7,
    marketplaceFeePercentage: parseFloat(process.env.MARKETPLACE_FEE_PERCENTAGE) || 2,
    cardsPerPack: 3,
  },

  // Battle Betting Configuration
  betting: {
    enabled: process.env.BETTING_ENABLED !== 'false',
    walletAddress: process.env.BETTING_WALLET_ADDRESS,
    platformFeePercentage: parseFloat(process.env.BATTLE_PLATFORM_FEE_PERCENTAGE) || 5,
    gracePeriodMinutes: parseInt(process.env.BATTLE_GRACE_PERIOD_MINUTES, 10) || 3,
    minBetEth: parseFloat(process.env.MIN_BET_ETH) || 0.01,
    maxBetEth: parseFloat(process.env.MAX_BET_ETH) || 10,
    fixedBetTiers: [0, 0.01, 0.05, 0.1, 0.5, 1], // 0 = free lobby
  },

  // Pack Prices (in ETH)
  packPrices: {
    free: 0,
    beginner: parseFloat(process.env.BEGINNER_PACK_PRICE) || 0.05,
    loyalist: parseFloat(process.env.LOYALIST_PACK_PRICE) || 0.25,
    legendary: parseFloat(process.env.LEGENDARY_PACK_PRICE) || 1,
  },

  // Pack Rarity Chances (must sum to 1.0)
  // Rarities: common, uncommon, rare, legendary
  packChances: {
    free: {
      common: 1.0,
      uncommon: 0,
      rare: 0,
      legendary: 0,
    },
    beginner: {
      common: 0.99,
      uncommon: 0.01,
      rare: 0,
      legendary: 0,
    },
    loyalist: {
      common: 0.95,
      uncommon: 0.049,
      rare: 0.001,
      legendary: 0,
    },
    legendary: {
      common: 0.95,
      uncommon: 0.048,
      rare: 0.0019999,
      legendary: 0.0000001,
    },
  },
};

// Validate required configuration
const requiredEnvVars = [
  "QUICKNODE_RPC_TESTNET",
  "DEPLOYER_PRIVATE_KEY",
  "TREASURY_WALLET_ADDRESS",
  "DB_PASSWORD",
  "PRIVY_APP_ID",
  "PRIVY_APP_SECRET",
  "JWT_SECRET",
];

const missingEnvVars = requiredEnvVars.filter((envVar) => !process.env[envVar]);

if (missingEnvVars.length > 0 && config.nodeEnv !== "development") {
  console.warn(`Warning: Missing environment variables: ${missingEnvVars.join(", ")}`);
}

module.exports = config;
