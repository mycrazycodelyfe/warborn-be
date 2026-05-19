const Redis = require("ioredis");
const config = require("./index");

// Create Redis client
const redis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password || undefined,
  db: config.redis.db,
  retryStrategy: (times) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  maxRetriesPerRequest: 3,
});

redis.on("connect", () => {
  console.log("✅ Redis connected successfully");
});

redis.on("error", (err) => {
  console.error("❌ Redis connection error:", err.message);
});

// Redis key prefixes
const KEYS = {
  // Lobby keys
  LOBBY: "warborn:lobby:",
  LOBBY_LIST: "warborn:lobbies",
  LOBBY_PLAYERS: "warborn:lobby:players:",
  
  // Battle keys
  BATTLE: "warborn:battle:",
  BATTLE_STATE: "warborn:battle:state:",
  BATTLE_TURN: "warborn:battle:turn:",
  
  // Chat keys
  CHAT_GLOBAL: "warborn:chat:global",
  CHAT_LOBBY: "warborn:chat:lobby:",
  
  // User online status
  USER_ONLINE: "warborn:user:online:",
  ONLINE_USERS: "warborn:online_users",
  
  // Rate limiting
  RATE_LIMIT: "warborn:ratelimit:",
  
  // Session
  SESSION: "warborn:session:",
};

// Lobby TTL (30 minutes)
const LOBBY_TTL = 1800;

// Battle TTL (1 hour)
const BATTLE_TTL = 3600;

// Chat message TTL (24 hours)
const CHAT_TTL = 86400;

// User online TTL (5 minutes)
const USER_ONLINE_TTL = 300;

// Test Redis connection
async function testRedisConnection() {
  try {
    await redis.ping();
    return true;
  } catch (error) {
    console.error("❌ Redis connection test failed:", error.message);
    return false;
  }
}

module.exports = {
  redis,
  testRedisConnection,
  KEYS,
  LOBBY_TTL,
  BATTLE_TTL,
  CHAT_TTL,
  USER_ONLINE_TTL,
};
