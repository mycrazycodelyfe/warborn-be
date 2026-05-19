// Utility functions for Warborn Backend

/**
 * Get ISO week number and year
 */
function getWeekNumber(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { week: weekNo, year: d.getUTCFullYear() };
}

/**
 * Validate Ethereum address
 */
function isValidAddress(address) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

/**
 * Normalize Ethereum address to lowercase
 */
function normalizeAddress(address) {
  if (!address) return null;
  return address.toLowerCase();
}

/**
 * Sleep for a given number of milliseconds
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Format error for API response
 */
function formatError(error) {
  if (error.code === "ECONNREFUSED") {
    return { message: "Service unavailable", code: "SERVICE_UNAVAILABLE" };
  }
  if (error.code === "TIMEOUT") {
    return { message: "Request timeout", code: "TIMEOUT" };
  }
  return { message: error.message || "Unknown error", code: error.code || "UNKNOWN" };
}

/**
 * Generate random card based on rarity chances
 */
function rollCardRarity(chances) {
  const roll = Math.random();
  let cumulative = 0;

  if (chances.legendary > 0) {
    cumulative += chances.legendary;
    if (roll < cumulative) return "legendary";
  }

  if (chances.rare > 0) {
    cumulative += chances.rare;
    if (roll < cumulative) return "rare";
  }

  if (chances.uncommon > 0) {
    cumulative += chances.uncommon;
    if (roll < cumulative) return "uncommon";
  }

  return "common";
}

/**
 * Calculate platform fee
 */
function calculatePlatformFee(amountEth, feePercentage) {
  const fee = (amountEth * feePercentage) / 100;
  const sellerReceives = amountEth - fee;
  return { fee, sellerReceives };
}

/**
 * Pagination helper
 */
function getPagination(page = 1, limit = 20) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;
  return { page: safePage, limit: safeLimit, offset };
}

/**
 * Format pagination response
 */
function formatPaginatedResponse(data, total, page, limit) {
  const totalPages = Math.ceil(total / limit);
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

/**
 * Rarity enum mapping
 */
const RARITY = {
  COMMON: 0,
  UNCOMMON: 1,
  RARE: 2,
  LEGENDARY: 3,
};

const RARITY_NAMES = ["common", "uncommon", "rare", "legendary"];

function getRarityName(rarityIndex) {
  return RARITY_NAMES[rarityIndex] || "common";
}

function getRarityIndex(rarityName) {
  return RARITY[rarityName.toUpperCase()] ?? 0;
}

module.exports = {
  getWeekNumber,
  isValidAddress,
  normalizeAddress,
  sleep,
  formatError,
  rollCardRarity,
  calculatePlatformFee,
  getPagination,
  formatPaginatedResponse,
  RARITY,
  RARITY_NAMES,
  getRarityName,
  getRarityIndex,
};
