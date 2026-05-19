const express = require("express");
const { provider, ethers } = require("../config/blockchain");
const config = require("../config");
const { normalizeAddress } = require("../utils/helpers");
const { rateLimiter, strictRateLimiter } = require("../middleware/rateLimiter");

const router = express.Router();

/**
 * GET /api/rpc/chain-id
 * Get the chain ID
 */
router.get("/chain-id", async (req, res) => {
  try {
    const network = await provider.getNetwork();
    res.json({
      chainId: Number(network.chainId),
      chainIdHex: "0x" + network.chainId.toString(16),
    });
  } catch (error) {
    console.error("Get chain ID error:", error);
    res.status(500).json({ error: "Failed to get chain ID" });
  }
});

/**
 * GET /api/rpc/block-number
 * Get the current block number
 */
router.get("/block-number", async (req, res) => {
  try {
    const blockNumber = await provider.getBlockNumber();
    res.json({
      blockNumber,
      blockNumberHex: "0x" + blockNumber.toString(16),
    });
  } catch (error) {
    console.error("Get block number error:", error);
    res.status(500).json({ error: "Failed to get block number" });
  }
});

/**
 * GET /api/rpc/gas-price
 * Get the current gas price
 */
router.get("/gas-price", async (req, res) => {
  try {
    const feeData = await provider.getFeeData();
    res.json({
      gasPrice: feeData.gasPrice ? feeData.gasPrice.toString() : null,
      gasPriceGwei: feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, "gwei") : null,
      maxFeePerGas: feeData.maxFeePerGas ? feeData.maxFeePerGas.toString() : null,
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas ? feeData.maxPriorityFeePerGas.toString() : null,
    });
  } catch (error) {
    console.error("Get gas price error:", error);
    res.status(500).json({ error: "Failed to get gas price" });
  }
});

/**
 * GET /api/rpc/balance/:address
 * Get ETH balance for an address
 */
router.get("/balance/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);
    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    const balance = await provider.getBalance(address);
    res.json({
      address,
      balance: balance.toString(),
      balanceEth: ethers.formatEther(balance),
      balanceHex: "0x" + balance.toString(16),
    });
  } catch (error) {
    console.error("Get balance error:", error);
    res.status(500).json({ error: "Failed to get balance" });
  }
});

/**
 * GET /api/rpc/transaction/:hash
 * Get transaction by hash
 */
router.get("/transaction/:hash", async (req, res) => {
  try {
    const hash = req.params.hash;
    if (!hash || !hash.startsWith("0x") || hash.length !== 66) {
      return res.status(400).json({ error: "Invalid transaction hash" });
    }

    const tx = await provider.getTransaction(hash);
    if (!tx) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    res.json({
      hash: tx.hash,
      from: tx.from,
      to: tx.to,
      value: tx.value.toString(),
      valueEth: ethers.formatEther(tx.value),
      gasLimit: tx.gasLimit.toString(),
      gasPrice: tx.gasPrice ? tx.gasPrice.toString() : null,
      nonce: tx.nonce,
      data: tx.data,
      blockNumber: tx.blockNumber,
      blockHash: tx.blockHash,
      chainId: Number(tx.chainId),
    });
  } catch (error) {
    console.error("Get transaction error:", error);
    res.status(500).json({ error: "Failed to get transaction" });
  }
});

/**
 * GET /api/rpc/transaction-receipt/:hash
 * Get transaction receipt by hash
 */
router.get("/transaction-receipt/:hash", async (req, res) => {
  try {
    const hash = req.params.hash;
    if (!hash || !hash.startsWith("0x") || hash.length !== 66) {
      return res.status(400).json({ error: "Invalid transaction hash" });
    }

    const receipt = await provider.getTransactionReceipt(hash);
    if (!receipt) {
      return res.status(404).json({ error: "Transaction receipt not found (tx may be pending)" });
    }

    res.json({
      transactionHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      from: receipt.from,
      to: receipt.to,
      contractAddress: receipt.contractAddress,
      status: receipt.status,
      statusText: receipt.status === 1 ? "success" : "failed",
      gasUsed: receipt.gasUsed.toString(),
      cumulativeGasUsed: receipt.cumulativeGasUsed.toString(),
      effectiveGasPrice: receipt.gasPrice ? receipt.gasPrice.toString() : null,
      logsCount: receipt.logs.length,
    });
  } catch (error) {
    console.error("Get transaction receipt error:", error);
    res.status(500).json({ error: "Failed to get transaction receipt" });
  }
});

/**
 * GET /api/rpc/block/:blockNumber
 * Get block by number (use "latest" for latest block)
 */
router.get("/block/:blockNumber", async (req, res) => {
  try {
    let blockTag = req.params.blockNumber;
    
    if (blockTag !== "latest" && blockTag !== "pending" && blockTag !== "earliest") {
      blockTag = parseInt(blockTag, 10);
      if (isNaN(blockTag)) {
        return res.status(400).json({ error: "Invalid block number" });
      }
    }

    const block = await provider.getBlock(blockTag);
    if (!block) {
      return res.status(404).json({ error: "Block not found" });
    }

    res.json({
      number: block.number,
      hash: block.hash,
      parentHash: block.parentHash,
      timestamp: block.timestamp,
      timestampDate: new Date(block.timestamp * 1000).toISOString(),
      nonce: block.nonce,
      difficulty: block.difficulty ? block.difficulty.toString() : null,
      gasLimit: block.gasLimit.toString(),
      gasUsed: block.gasUsed.toString(),
      miner: block.miner,
      transactionCount: block.transactions.length,
      baseFeePerGas: block.baseFeePerGas ? block.baseFeePerGas.toString() : null,
    });
  } catch (error) {
    console.error("Get block error:", error);
    res.status(500).json({ error: "Failed to get block" });
  }
});

/**
 * GET /api/rpc/transaction-count/:address
 * Get transaction count (nonce) for an address
 */
router.get("/transaction-count/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);
    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    const count = await provider.getTransactionCount(address);
    res.json({
      address,
      transactionCount: count,
      nonce: count,
    });
  } catch (error) {
    console.error("Get transaction count error:", error);
    res.status(500).json({ error: "Failed to get transaction count" });
  }
});

/**
 * POST /api/rpc/call
 * Execute a read-only contract call (eth_call)
 */
router.post("/call", rateLimiter, async (req, res) => {
  try {
    const { to, data, blockTag } = req.body;

    if (!to || !data) {
      return res.status(400).json({ error: "Missing required fields: to, data" });
    }

    const normalizedTo = normalizeAddress(to);
    if (!normalizedTo) {
      return res.status(400).json({ error: "Invalid 'to' address" });
    }

    const result = await provider.call({
      to: normalizedTo,
      data,
    }, blockTag || "latest");

    res.json({
      result,
    });
  } catch (error) {
    console.error("Contract call error:", error);
    res.status(500).json({ error: error.message || "Contract call failed" });
  }
});

/**
 * POST /api/rpc/estimate-gas
 * Estimate gas for a transaction
 */
router.post("/estimate-gas", rateLimiter, async (req, res) => {
  try {
    const { from, to, value, data } = req.body;

    if (!to) {
      return res.status(400).json({ error: "Missing required field: to" });
    }

    const txRequest = {
      to: normalizeAddress(to),
    };

    if (from) txRequest.from = normalizeAddress(from);
    if (value) txRequest.value = value;
    if (data) txRequest.data = data;

    const gasEstimate = await provider.estimateGas(txRequest);

    res.json({
      gasEstimate: gasEstimate.toString(),
      gasEstimateHex: "0x" + gasEstimate.toString(16),
    });
  } catch (error) {
    console.error("Estimate gas error:", error);
    res.status(500).json({ error: error.message || "Gas estimation failed" });
  }
});

/**
 * POST /api/rpc/send-raw-transaction
 * Broadcast a signed raw transaction (Rate Limited)
 */
router.post("/send-raw-transaction", strictRateLimiter, async (req, res) => {
  try {
    const { signedTransaction } = req.body;

    if (!signedTransaction) {
      return res.status(400).json({ error: "Missing signedTransaction" });
    }

    if (!signedTransaction.startsWith("0x")) {
      return res.status(400).json({ error: "signedTransaction must be hex string starting with 0x" });
    }

    const txResponse = await provider.broadcastTransaction(signedTransaction);

    res.json({
      success: true,
      hash: txResponse.hash,
      from: txResponse.from,
      to: txResponse.to,
      nonce: txResponse.nonce,
    });
  } catch (error) {
    console.error("Send raw transaction error:", error);
    res.status(500).json({ error: error.message || "Failed to broadcast transaction" });
  }
});

/**
 * GET /api/rpc/code/:address
 * Get contract bytecode at an address
 */
router.get("/code/:address", async (req, res) => {
  try {
    const address = normalizeAddress(req.params.address);
    if (!address) {
      return res.status(400).json({ error: "Invalid address" });
    }

    const code = await provider.getCode(address);

    res.json({
      address,
      code,
      isContract: code !== "0x",
      codeSize: code === "0x" ? 0 : (code.length - 2) / 2, // bytes
    });
  } catch (error) {
    console.error("Get code error:", error);
    res.status(500).json({ error: "Failed to get code" });
  }
});

/**
 * POST /api/rpc/logs
 * Get logs/events with filters
 */
router.post("/logs", rateLimiter, async (req, res) => {
  try {
    const { address, topics, fromBlock, toBlock } = req.body;

    const filter = {};
    
    if (address) {
      filter.address = normalizeAddress(address);
    }
    if (topics) {
      filter.topics = topics;
    }
    if (fromBlock !== undefined) {
      filter.fromBlock = fromBlock;
    }
    if (toBlock !== undefined) {
      filter.toBlock = toBlock;
    }

    const logs = await provider.getLogs(filter);

    res.json({
      count: logs.length,
      logs: logs.map(log => ({
        address: log.address,
        topics: log.topics,
        data: log.data,
        blockNumber: log.blockNumber,
        blockHash: log.blockHash,
        transactionHash: log.transactionHash,
        transactionIndex: log.transactionIndex,
        logIndex: log.index,
      })),
    });
  } catch (error) {
    console.error("Get logs error:", error);
    res.status(500).json({ error: error.message || "Failed to get logs" });
  }
});

/**
 * GET /api/rpc/network-status
 * Get comprehensive network status
 */
router.get("/network-status", async (req, res) => {
  try {
    const [network, blockNumber, feeData] = await Promise.all([
      provider.getNetwork(),
      provider.getBlockNumber(),
      provider.getFeeData(),
    ]);

    const latestBlock = await provider.getBlock(blockNumber);

    res.json({
      network: config.network,
      chainId: Number(network.chainId),
      chainIdHex: "0x" + network.chainId.toString(16),
      blockNumber,
      blockTimestamp: latestBlock ? latestBlock.timestamp : null,
      blockTimestampDate: latestBlock ? new Date(latestBlock.timestamp * 1000).toISOString() : null,
      gasPrice: feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, "gwei") + " gwei" : null,
      maxFeePerGas: feeData.maxFeePerGas ? ethers.formatUnits(feeData.maxFeePerGas, "gwei") + " gwei" : null,
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas ? ethers.formatUnits(feeData.maxPriorityFeePerGas, "gwei") + " gwei" : null,
      contracts: {
        nft: config.nftContractAddress,
        warToken: config.warTokenAddress,
        treasury: config.treasuryWalletAddress,
      },
    });
  } catch (error) {
    console.error("Get network status error:", error);
    res.status(500).json({ error: "Failed to get network status" });
  }
});

module.exports = router;
