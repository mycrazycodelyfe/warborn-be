const { RateLimiterRedis, RateLimiterMemory } = require("rate-limiter-flexible");
const { redis } = require("../config/redis");

// Redis-based rate limiter (primary)
let rateLimiterRedis;
let rateLimiterMemory;

try {
  rateLimiterRedis = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: "warborn_rl",
    points: 100, // Number of requests
    duration: 60, // Per 60 seconds
    blockDuration: 60, // Block for 60 seconds if exceeded
  });
} catch (error) {
  console.warn("Redis rate limiter failed, using memory fallback");
}

// Memory fallback
rateLimiterMemory = new RateLimiterMemory({
  points: 100,
  duration: 60,
});

/**
 * Standard API rate limiter
 */
async function rateLimiter(req, res, next) {
  const key = req.user?.wallet_address || req.ip;
  
  try {
    const limiter = rateLimiterRedis || rateLimiterMemory;
    await limiter.consume(key);
    next();
  } catch (error) {
    if (error.remainingPoints !== undefined) {
      res.set("Retry-After", Math.ceil(error.msBeforeNext / 1000));
      return res.status(429).json({
        error: "Too many requests",
        retryAfter: Math.ceil(error.msBeforeNext / 1000),
      });
    }
    // If limiter fails, allow request through
    next();
  }
}

/**
 * Strict rate limiter for sensitive operations (minting, purchases)
 */
const strictLimiter = new RateLimiterMemory({
  points: 5, // 5 requests
  duration: 60, // Per minute
});

async function strictRateLimiter(req, res, next) {
  const key = `strict_${req.user?.wallet_address || req.ip}`;
  
  try {
    await strictLimiter.consume(key);
    next();
  } catch (error) {
    res.set("Retry-After", Math.ceil(error.msBeforeNext / 1000));
    return res.status(429).json({
      error: "Too many requests for this operation",
      retryAfter: Math.ceil(error.msBeforeNext / 1000),
    });
  }
}

/**
 * WebSocket rate limiter
 */
const wsLimiter = new RateLimiterMemory({
  points: 30, // 30 messages
  duration: 10, // Per 10 seconds
});

async function wsRateLimiter(socketId) {
  try {
    await wsLimiter.consume(socketId);
    return true;
  } catch (error) {
    return false;
  }
}

module.exports = {
  rateLimiter,
  strictRateLimiter,
  wsRateLimiter,
};
