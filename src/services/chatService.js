const { redis, KEYS, CHAT_TTL } = require("../config/redis");
const { pool } = require("../config/database");

/**
 * Send a chat message
 */
async function sendMessage(userId, username, message, lobbyId = null) {
  const messageData = {
    id: `${Date.now()}_${userId}`,
    userId,
    username: username || `User_${userId}`,
    message: message.substring(0, 500), // Limit message length
    lobbyId,
    type: "text",
    timestamp: Date.now(),
  };

  // Save to Redis for real-time
  const key = lobbyId ? `${KEYS.CHAT_LOBBY}${lobbyId}` : KEYS.CHAT_GLOBAL;
  await redis.lpush(key, JSON.stringify(messageData));
  await redis.ltrim(key, 0, 99); // Keep last 100 messages
  await redis.expire(key, CHAT_TTL);

  // Save to MySQL for history
  await pool.execute(
    "INSERT INTO chat_messages (user_id, lobby_id, message, message_type) VALUES (?, ?, ?, ?)",
    [userId, lobbyId, message, "text"]
  );

  return messageData;
}

/**
 * Get recent chat messages
 */
async function getMessages(lobbyId = null, limit = 50) {
  const key = lobbyId ? `${KEYS.CHAT_LOBBY}${lobbyId}` : KEYS.CHAT_GLOBAL;
  
  // Try Redis first
  const messages = await redis.lrange(key, 0, limit - 1);
  
  if (messages.length > 0) {
    return messages.map((m) => JSON.parse(m)).reverse();
  }

  // Fallback to MySQL
  const query = lobbyId
    ? `SELECT cm.*, u.username, u.wallet_address 
       FROM chat_messages cm 
       JOIN users u ON cm.user_id = u.id 
       WHERE cm.lobby_id = ? AND cm.is_deleted = FALSE 
       ORDER BY cm.created_at DESC 
       LIMIT ?`
    : `SELECT cm.*, u.username, u.wallet_address 
       FROM chat_messages cm 
       JOIN users u ON cm.user_id = u.id 
       WHERE cm.lobby_id IS NULL AND cm.is_deleted = FALSE 
       ORDER BY cm.created_at DESC 
       LIMIT ?`;

  const params = lobbyId ? [lobbyId, limit] : [limit];
  const [rows] = await pool.execute(query, params);

  return rows.reverse().map((row) => ({
    id: row.id,
    userId: row.user_id,
    username: row.username || `User_${row.user_id}`,
    message: row.message,
    lobbyId: row.lobby_id,
    type: row.message_type,
    timestamp: new Date(row.created_at).getTime(),
  }));
}

/**
 * Send system message
 */
async function sendSystemMessage(message, lobbyId = null) {
  const messageData = {
    id: `system_${Date.now()}`,
    userId: null,
    username: "System",
    message,
    lobbyId,
    type: "system",
    timestamp: Date.now(),
  };

  const key = lobbyId ? `${KEYS.CHAT_LOBBY}${lobbyId}` : KEYS.CHAT_GLOBAL;
  await redis.lpush(key, JSON.stringify(messageData));
  await redis.ltrim(key, 0, 99);
  await redis.expire(key, CHAT_TTL);

  return messageData;
}

/**
 * Delete a message (soft delete)
 */
async function deleteMessage(messageId, userId) {
  await pool.execute(
    "UPDATE chat_messages SET is_deleted = TRUE WHERE id = ? AND user_id = ?",
    [messageId, userId]
  );
  return { success: true };
}

module.exports = {
  sendMessage,
  getMessages,
  sendSystemMessage,
  deleteMessage,
  // Aliases for socket handlers
  saveMessage: async (room, userId, message) => {
    const lobbyId = room === 'global' ? null : room.replace('lobby:', '');
    return sendMessage(userId, null, message, lobbyId);
  },
  getRecentMessages: async (room, limit = 50) => {
    const lobbyId = room === 'global' ? null : room.replace('lobby:', '');
    return getMessages(lobbyId, limit);
  },
};
