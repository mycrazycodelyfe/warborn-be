const { ethers } = require("ethers");
const config = require("./index");
const WarbornNFTABI = require("../abi/WarbornNFT");
const ERC20ABI = require("../abi/ERC20");

// Create provider
const provider = new ethers.JsonRpcProvider(config.rpcUrl, {
  chainId: config.chainId,
  name: config.isMainnet ? "base" : "base-sepolia",
});

// Create deployer wallet (for minting NFTs)
let deployerWallet = null;
if (config.deployerPrivateKey) {
  deployerWallet = new ethers.Wallet(config.deployerPrivateKey, provider);
}

// Create treasury wallet (for marketplace operations)
let treasuryWallet = null;
if (config.treasuryPrivateKey) {
  treasuryWallet = new ethers.Wallet(config.treasuryPrivateKey, provider);
}

// Create betting wallet (for battle bet payouts)
let bettingWallet = null;
if (config.bettingWalletPrivateKey) {
  bettingWallet = new ethers.Wallet(config.bettingWalletPrivateKey, provider);
}

// Create contract instances
let nftContract = null;
let nftContractWithSigner = null;
let warTokenContract = null;

if (config.nftContractAddress) {
  nftContract = new ethers.Contract(config.nftContractAddress, WarbornNFTABI, provider);
  if (deployerWallet) {
    nftContractWithSigner = new ethers.Contract(config.nftContractAddress, WarbornNFTABI, deployerWallet);
  }
}

if (config.warTokenAddress) {
  warTokenContract = new ethers.Contract(config.warTokenAddress, ERC20ABI, provider);
}

// Test blockchain connection
async function testConnection() {
  try {
    const network = await provider.getNetwork();
    const blockNumber = await provider.getBlockNumber();
    console.log(`✅ Blockchain connected - Network: ${network.name} (Chain ID: ${network.chainId}), Block: ${blockNumber}`);
    
    if (deployerWallet) {
      const balance = await provider.getBalance(deployerWallet.address);
      console.log(`   Deployer wallet: ${deployerWallet.address} (${ethers.formatEther(balance)} ETH)`);
    }

    if (bettingWallet) {
      const balance = await provider.getBalance(bettingWallet.address);
      console.log(`   Betting wallet: ${bettingWallet.address} (${ethers.formatEther(balance)} ETH)`);
    }
    
    return true;
  } catch (error) {
    console.error("❌ Blockchain connection failed:", error.message);
    return false;
  }
}

// Get NFT contract with treasury signer (for transfers)
function getNFTContractWithTreasury() {
  if (!treasuryWallet || !config.nftContractAddress) return null;
  return new ethers.Contract(config.nftContractAddress, WarbornNFTABI, treasuryWallet);
}

/**
 * Initialize blockchain - test connection
 */
async function initBlockchain() {
  return testConnection();
}

/**
 * Get provider instance
 */
function getProvider() {
  return provider;
}

/**
 * Get aggressive gas settings for faster transaction confirmation
 * @returns {Promise<{maxFeePerGas: bigint, maxPriorityFeePerGas: bigint}>}
 */
async function getAggressiveGasSettings() {
  const feeData = await provider.getFeeData();
  
  // Aggressive: 50% higher maxFee, 2x priority fee
  const maxFeePerGas = feeData.maxFeePerGas * 150n / 100n;
  const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas * 200n / 100n;
  
  return {
    maxFeePerGas,
    maxPriorityFeePerGas,
  };
}

/**
 * Send ETH from betting wallet to winner
 */
async function sendBettingPayout(toAddress, amountEth) {
  if (!bettingWallet) {
    throw new Error("Betting wallet not configured");
  }

  const amountWei = ethers.parseEther(amountEth.toString());
  const gasSettings = await getAggressiveGasSettings();
  
  const tx = await bettingWallet.sendTransaction({
    to: toAddress,
    value: amountWei,
    ...gasSettings,
  });

  const receipt = await tx.wait();
  return {
    txHash: receipt.hash,
    from: bettingWallet.address,
    to: toAddress,
    amount: amountEth,
  };
}

/**
 * Send ETH from betting wallet (for refunds)
 */
async function sendBettingRefund(toAddress, amountEth) {
  return sendBettingPayout(toAddress, amountEth);
}

/**
 * Get betting wallet balance
 */
async function getBettingWalletBalance() {
  if (!bettingWallet) {
    return { address: null, balance: "0" };
  }
  const balance = await provider.getBalance(bettingWallet.address);
  return {
    address: bettingWallet.address,
    balance: ethers.formatEther(balance),
  };
}

module.exports = {
  provider,
  getProvider,
  deployerWallet,
  treasuryWallet,
  bettingWallet,
  nftContract,
  nftContractWithSigner,
  warTokenContract,
  getNFTContractWithTreasury,
  getAggressiveGasSettings,
  testConnection,
  initBlockchain,
  sendBettingPayout,
  sendBettingRefund,
  getBettingWalletBalance,
  ethers,
};
