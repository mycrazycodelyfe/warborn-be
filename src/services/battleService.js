const { v4: uuidv4 } = require("uuid");
const { redis, KEYS, LOBBY_TTL, BATTLE_TTL } = require("../config/redis");
const { pool } = require("../config/database");
const config = require("../config");
const { sendBettingPayout, sendBettingRefund } = require("../config/blockchain");

// Lobby statuses
const LOBBY_STATUS = {
  WAITING: "waiting",
  WAITING_BETS: "waiting_bets", // Waiting for bet confirmations
  READY: "ready",
  IN_BATTLE: "in_battle",
  FINISHED: "finished",
  CANCELLED: "cancelled",
};

// Player statuses in lobby
const PLAYER_STATUS = {
  NOT_READY: "not_ready",
  READY: "ready",
  BET_PENDING: "bet_pending",
  BET_CONFIRMED: "bet_confirmed",
};

// Bet types
const BET_TYPE = {
  FREE: "free",
  FIXED: "fixed",
  CUSTOM: "custom",
};

/**
 * Create a new lobby with optional betting
 */
async function createLobby(ownerId, ownerWallet, ownerDeckId, betAmount = 0, betType = BET_TYPE.FREE) {
  const lobbyId = uuidv4();

  // Validate bet amount
  if (betType !== BET_TYPE.FREE) {
    if (betAmount < config.betting.minBetEth) {
      throw new Error(`Minimum bet is ${config.betting.minBetEth} ETH`);
    }
    if (betAmount > config.betting.maxBetEth) {
      throw new Error(`Maximum bet is ${config.betting.maxBetEth} ETH`);
    }
    if (betType === BET_TYPE.FIXED && !config.betting.fixedBetTiers.includes(betAmount)) {
      throw new Error(`Invalid fixed bet tier. Available: ${config.betting.fixedBetTiers.join(', ')} ETH`);
    }
  }

  const lobby = {
    id: lobbyId,
    ownerId,
    ownerWallet,
    status: LOBBY_STATUS.WAITING,
    maxPlayers: 2,
    createdAt: Date.now(),
    // Betting info
    betAmount: betType === BET_TYPE.FREE ? 0 : betAmount,
    betType,
    prizePool: 0,
    players: [
      {
        id: ownerId,
        wallet: ownerWallet,
        deckId: ownerDeckId,
        status: PLAYER_STATUS.NOT_READY,
        isOwner: true,
        betStatus: betType === BET_TYPE.FREE ? 'confirmed' : 'pending',
        betTxHash: null,
      },
    ],
  };

  // Save to Redis
  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  // Add to lobby list
  await redis.zadd(KEYS.LOBBY_LIST, Date.now(), lobbyId);

  // Save to DB for bet tracking
  await pool.execute(
    `INSERT INTO battle_lobbies (id, owner_id, bet_amount_eth, bet_type, status, player_1_id) 
     VALUES (?, ?, ?, ?, 'waiting', ?)`,
    [lobbyId, ownerId, lobby.betAmount, betType, ownerId]
  );

  return lobby;
}

/**
 * Get lobby by ID
 */
async function getLobby(lobbyId) {
  const data = await redis.get(`${KEYS.LOBBY}${lobbyId}`);
  return data ? JSON.parse(data) : null;
}

/**
 * Join a lobby
 */
async function joinLobby(lobbyId, playerId, playerWallet, deckId) {
  const lobby = await getLobby(lobbyId);

  if (!lobby) {
    throw new Error("Lobby not found");
  }

  if (lobby.status !== LOBBY_STATUS.WAITING) {
    throw new Error("Lobby is not accepting players");
  }

  if (lobby.players.length >= lobby.maxPlayers) {
    throw new Error("Lobby is full");
  }

  // Check if player already in lobby
  if (lobby.players.some((p) => p.id === playerId)) {
    throw new Error("Already in this lobby");
  }

  lobby.players.push({
    id: playerId,
    wallet: playerWallet,
    deckId,
    status: PLAYER_STATUS.NOT_READY,
    isOwner: false,
    betStatus: lobby.betType === BET_TYPE.FREE ? 'confirmed' : 'pending',
    betTxHash: null,
  });

  // Update DB
  await pool.execute(
    `UPDATE battle_lobbies SET player_2_id = ? WHERE id = ?`,
    [playerId, lobbyId]
  );

  // Update Redis
  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  return lobby;
}

/**
 * Leave a lobby
 */
async function leaveLobby(lobbyId, playerId) {
  const lobby = await getLobby(lobbyId);

  if (!lobby) {
    throw new Error("Lobby not found");
  }

  const playerIndex = lobby.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1) {
    throw new Error("Player not in lobby");
  }

  const player = lobby.players[playerIndex];

  // If owner leaves, delete lobby
  if (player.isOwner) {
    await deleteLobby(lobbyId);
    return { deleted: true };
  }

  // Remove player
  lobby.players.splice(playerIndex, 1);
  lobby.status = LOBBY_STATUS.WAITING;

  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  return lobby;
}

/**
 * Delete a lobby (and refund bets if necessary)
 */
async function deleteLobby(lobbyId) {
  const lobby = await getLobby(lobbyId);
  
  // Update DB status
  await pool.execute(
    `UPDATE battle_lobbies SET status = 'cancelled' WHERE id = ?`,
    [lobbyId]
  );
  
  await redis.del(`${KEYS.LOBBY}${lobbyId}`);
  await redis.zrem(KEYS.LOBBY_LIST, lobbyId);
  
  return lobby;
}

/**
 * Confirm bet deposit for a player
 */
async function confirmBet(lobbyId, playerId, txHash) {
  const lobby = await getLobby(lobbyId);

  if (!lobby) {
    throw new Error("Lobby not found");
  }

  if (lobby.betType === BET_TYPE.FREE) {
    throw new Error("This is a free lobby, no bet required");
  }

  const player = lobby.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error("Player not in lobby");
  }

  if (player.betStatus === 'confirmed') {
    throw new Error("Bet already confirmed");
  }

  // Update player bet status
  player.betStatus = 'confirmed';
  player.betTxHash = txHash;

  // Update prize pool
  lobby.prizePool = (lobby.prizePool || 0) + lobby.betAmount;

  // Check if all bets are confirmed
  const allBetsConfirmed = lobby.players.every(p => p.betStatus === 'confirmed');
  
  if (allBetsConfirmed && lobby.players.length === lobby.maxPlayers) {
    lobby.status = LOBBY_STATUS.WAITING;
  }

  // Save bet transaction to DB
  await pool.execute(
    `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status)
     VALUES (?, ?, 'deposit', ?, ?, 'confirmed')`,
    [lobbyId, playerId, lobby.betAmount, txHash]
  );

  // Update lobby in DB
  const isPlayer1 = lobby.players[0].id === playerId;
  if (isPlayer1) {
    await pool.execute(
      `UPDATE battle_lobbies SET player_1_bet_tx = ?, player_1_bet_confirmed = TRUE WHERE id = ?`,
      [txHash, lobbyId]
    );
  } else {
    await pool.execute(
      `UPDATE battle_lobbies SET player_2_bet_tx = ?, player_2_bet_confirmed = TRUE WHERE id = ?`,
      [txHash, lobbyId]
    );
  }

  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  return lobby;
}

/**
 * Toggle player ready status
 */
async function setPlayerReady(lobbyId, playerId, isReady) {
  const lobby = await getLobby(lobbyId);

  if (!lobby) {
    throw new Error("Lobby not found");
  }

  const player = lobby.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error("Player not in lobby");
  }

  // For paid lobbies, must confirm bet before ready
  if (lobby.betType !== BET_TYPE.FREE && player.betStatus !== 'confirmed') {
    throw new Error("Must confirm bet deposit before marking ready");
  }

  player.status = isReady ? PLAYER_STATUS.READY : PLAYER_STATUS.NOT_READY;

  // Check if all players are ready
  const allReady = lobby.players.length === lobby.maxPlayers &&
    lobby.players.every((p) => p.status === PLAYER_STATUS.READY);

  if (allReady) {
    lobby.status = LOBBY_STATUS.READY;
  } else {
    lobby.status = LOBBY_STATUS.WAITING;
  }

  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  return lobby;
}

/**
 * Start battle from lobby (owner only)
 */
async function startBattle(lobbyId, ownerId) {
  const lobby = await getLobby(lobbyId);

  if (!lobby) {
    throw new Error("Lobby not found");
  }

  const owner = lobby.players.find((p) => p.id === ownerId);
  if (!owner || !owner.isOwner) {
    throw new Error("Only lobby owner can start battle");
  }

  if (lobby.status !== LOBBY_STATUS.READY) {
    throw new Error("Not all players are ready");
  }

  if (lobby.players.length !== lobby.maxPlayers) {
    throw new Error("Not enough players");
  }

  // Update lobby status
  lobby.status = LOBBY_STATUS.IN_BATTLE;

  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  // Create battle state
  const battleState = await createBattleState(lobby);

  return { lobby, battleState };
}

/**
 * Create initial battle state
 */
async function createBattleState(lobby) {
  const player1 = lobby.players[0];
  const player2 = lobby.players[1];

  // Get deck cards for both players
  const [deck1] = await pool.execute(
    `SELECT ud.*, c1.card_id as card1, c1.attack_power as card1_atk, c1.defense_power as card1_def,
            c2.card_id as card2, c2.attack_power as card2_atk, c2.defense_power as card2_def,
            c3.card_id as card3, c3.attack_power as card3_atk, c3.defense_power as card3_def
     FROM user_decks ud
     JOIN cards c1 ON ud.card_1_id = c1.card_id
     JOIN cards c2 ON ud.card_2_id = c2.card_id
     JOIN cards c3 ON ud.card_3_id = c3.card_id
     WHERE ud.id = ?`,
    [player1.deckId]
  );

  const [deck2] = await pool.execute(
    `SELECT ud.*, c1.card_id as card1, c1.attack_power as card1_atk, c1.defense_power as card1_def,
            c2.card_id as card2, c2.attack_power as card2_atk, c2.defense_power as card2_def,
            c3.card_id as card3, c3.attack_power as card3_atk, c3.defense_power as card3_def
     FROM user_decks ud
     JOIN cards c1 ON ud.card_1_id = c1.card_id
     JOIN cards c2 ON ud.card_2_id = c2.card_id
     JOIN cards c3 ON ud.card_3_id = c3.card_id
     WHERE ud.id = ?`,
    [player2.deckId]
  );

  if (deck1.length === 0 || deck2.length === 0) {
    throw new Error("Invalid deck configuration");
  }

  const battleState = {
    lobbyId: lobby.id,
    status: "in_progress",
    currentRound: 1,
    maxRounds: 3,
    currentTurn: player1.id, // Player 1 goes first
    // Betting info
    betAmount: lobby.betAmount || 0,
    betType: lobby.betType || BET_TYPE.FREE,
    prizePool: lobby.prizePool || 0,
    platformFee: 0,
    winnerPayout: 0,
    player1: {
      id: player1.id,
      wallet: player1.wallet,
      health: 100,
      cards: [
        { cardId: deck1[0].card1, attack: deck1[0].card1_atk, defense: deck1[0].card1_def, used: false },
        { cardId: deck1[0].card2, attack: deck1[0].card2_atk, defense: deck1[0].card2_def, used: false },
        { cardId: deck1[0].card3, attack: deck1[0].card3_atk, defense: deck1[0].card3_def, used: false },
      ],
      selectedCard: null,
      action: null,
    },
    player2: {
      id: player2.id,
      wallet: player2.wallet,
      health: 100,
      cards: [
        { cardId: deck2[0].card1, attack: deck2[0].card1_atk, defense: deck2[0].card1_def, used: false },
        { cardId: deck2[0].card2, attack: deck2[0].card2_atk, defense: deck2[0].card2_def, used: false },
        { cardId: deck2[0].card3, attack: deck2[0].card3_atk, defense: deck2[0].card3_def, used: false },
      ],
      selectedCard: null,
      action: null,
    },
    rounds: [],
    startedAt: Date.now(),
  };

  // Save battle state to Redis
  await redis.setex(
    `${KEYS.BATTLE_STATE}${lobby.id}`,
    BATTLE_TTL,
    JSON.stringify(battleState)
  );

  // Also save to MySQL for history
  await pool.execute(
    `INSERT INTO battles (lobby_id, player_1_id, player_2_id, player_1_deck_id, player_2_deck_id, bet_amount_eth, prize_pool_eth, status) 
     VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress')`,
    [lobby.id, player1.id, player2.id, player1.deckId, player2.deckId, battleState.betAmount, battleState.prizePool]
  );

  // Update lobby in DB
  await pool.execute(
    `UPDATE battle_lobbies SET status = 'in_battle', started_at = NOW() WHERE id = ?`,
    [lobby.id]
  );

  return battleState;
}

/**
 * Get battle state
 */
async function getBattleState(lobbyId) {
  const data = await redis.get(`${KEYS.BATTLE_STATE}${lobbyId}`);
  return data ? JSON.parse(data) : null;
}

/**
 * Submit battle action (select card and action)
 */
async function submitBattleAction(lobbyId, playerId, cardIndex, action) {
  const battleState = await getBattleState(lobbyId);

  if (!battleState) {
    throw new Error("Battle not found");
  }

  if (battleState.status !== "in_progress") {
    throw new Error("Battle is not in progress");
  }

  // Determine which player
  let player;
  if (battleState.player1.id === playerId) {
    player = battleState.player1;
  } else if (battleState.player2.id === playerId) {
    player = battleState.player2;
  } else {
    throw new Error("Player not in this battle");
  }

  // Validate card selection
  if (cardIndex < 0 || cardIndex >= player.cards.length) {
    throw new Error("Invalid card index");
  }

  if (player.cards[cardIndex].used) {
    throw new Error("Card already used");
  }

  // Validate action
  if (!["attack", "defend"].includes(action)) {
    throw new Error("Invalid action. Must be 'attack' or 'defend'");
  }

  // Set player's selection
  player.selectedCard = cardIndex;
  player.action = action;

  // Check if both players have submitted
  let battleEndResult = null;
  if (
    battleState.player1.selectedCard !== null &&
    battleState.player2.selectedCard !== null
  ) {
    // Resolve round
    battleEndResult = await resolveRound(battleState);
  }

  // Save state
  await redis.setex(
    `${KEYS.BATTLE_STATE}${lobbyId}`,
    BATTLE_TTL,
    JSON.stringify(battleState)
  );

  // If battle ended, return end result with payout info
  if (battleEndResult) {
    return {
      ...battleState,
      battleEnded: true,
      winner: battleEndResult.winnerId,
      winnerWallet: battleEndResult.winnerWallet,
      prizePool: battleEndResult.prizePool,
      platformFee: battleEndResult.platformFee,
      winnerPayout: battleEndResult.winnerPayout,
      payoutTxHash: battleEndResult.payoutTxHash,
      refund: battleEndResult.refund,
      refundTxHashes: battleEndResult.refundTxHashes,
    };
  }

  return battleState;
}

/**
 * Resolve a battle round
 */
async function resolveRound(battleState) {
  const p1 = battleState.player1;
  const p2 = battleState.player2;

  const p1Card = p1.cards[p1.selectedCard];
  const p2Card = p2.cards[p2.selectedCard];

  let p1Damage = 0;
  let p2Damage = 0;
  let roundWinner = null;

  // Combat resolution
  // Attack vs Attack: Both deal damage
  // Attack vs Defend: Attacker deals damage - defender's defense
  // Defend vs Defend: No damage

  if (p1.action === "attack" && p2.action === "attack") {
    p2Damage = p1Card.attack;
    p1Damage = p2Card.attack;
  } else if (p1.action === "attack" && p2.action === "defend") {
    p2Damage = Math.max(0, p1Card.attack - p2Card.defense);
  } else if (p1.action === "defend" && p2.action === "attack") {
    p1Damage = Math.max(0, p2Card.attack - p1Card.defense);
  }
  // defend vs defend = no damage

  // Apply damage
  p2.health -= p2Damage;
  p1.health -= p1Damage;

  // Determine round winner
  if (p2Damage > p1Damage) {
    roundWinner = p1.id;
  } else if (p1Damage > p2Damage) {
    roundWinner = p2.id;
  }

  // Mark cards as used
  p1Card.used = true;
  p2Card.used = true;

  // Record round
  const roundData = {
    round: battleState.currentRound,
    player1: {
      cardId: p1Card.cardId,
      action: p1.action,
      damageDealt: p2Damage,
      damageTaken: p1Damage,
    },
    player2: {
      cardId: p2Card.cardId,
      action: p2.action,
      damageDealt: p1Damage,
      damageTaken: p2Damage,
    },
    winner: roundWinner,
  };

  battleState.rounds.push(roundData);

  // Save round to DB
  await pool.execute(
    `INSERT INTO battle_rounds 
     (battle_id, round_number, player_1_card_id, player_2_card_id, 
      player_1_action, player_2_action, player_1_damage_dealt, player_2_damage_dealt, 
      round_winner_id, round_data)
     SELECT b.id, ?, ?, ?, ?, ?, ?, ?, ?, ?
     FROM battles b WHERE b.lobby_id = ?`,
    [
      battleState.currentRound,
      p1Card.cardId,
      p2Card.cardId,
      p1.action,
      p2.action,
      p2Damage,
      p1Damage,
      roundWinner,
      JSON.stringify(roundData),
      battleState.lobbyId,
    ]
  );

  // Reset selections for next round
  p1.selectedCard = null;
  p1.action = null;
  p2.selectedCard = null;
  p2.action = null;

  // Check for battle end
  if (p1.health <= 0 || p2.health <= 0 || battleState.currentRound >= battleState.maxRounds) {
    return await endBattle(battleState);
  } else {
    battleState.currentRound++;
    // Alternate who goes first
    battleState.currentTurn = battleState.currentTurn === p1.id ? p2.id : p1.id;
    return null;
  }
}

/**
 * End battle and record results (including bet payouts)
 */
async function endBattle(battleState) {
  const p1 = battleState.player1;
  const p2 = battleState.player2;

  // Determine winner
  let winnerId = null;
  let winnerWallet = null;
  if (p1.health > p2.health) {
    winnerId = p1.id;
    winnerWallet = p1.wallet;
  } else if (p2.health > p1.health) {
    winnerId = p2.id;
    winnerWallet = p2.wallet;
  }
  // If equal health, it's a draw (winnerId stays null)

  battleState.status = "finished";
  battleState.winnerId = winnerId;
  battleState.winnerWallet = winnerWallet;
  battleState.endedAt = Date.now();

  // Calculate payouts for paid battles
  let platformFee = 0;
  let winnerPayout = 0;
  let payoutTxHash = null;
  let refundTxHashes = [];
  
  if (battleState.betAmount > 0 && winnerId) {
    const prizePool = battleState.prizePool;
    platformFee = prizePool * (config.betting.platformFeePercentage / 100);
    winnerPayout = prizePool - platformFee;
    
    battleState.platformFee = platformFee;
    battleState.winnerPayout = winnerPayout;
    
    // Send payout from betting wallet to winner
    try {
      const payoutResult = await sendBettingPayout(winnerWallet, winnerPayout);
      payoutTxHash = payoutResult.txHash;
      
      // Record successful payout transaction
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status, confirmed_at)
         VALUES (?, ?, 'payout', ?, ?, 'confirmed', NOW())`,
        [battleState.lobbyId, winnerId, winnerPayout, payoutTxHash]
      );
    } catch (payoutError) {
      console.error('Payout failed:', payoutError);
      // Record failed payout - will need manual processing
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
         VALUES (?, ?, 'payout', ?, 'failed')`,
        [battleState.lobbyId, winnerId, winnerPayout]
      );
    }
    
    // Record platform fee (stays in betting wallet)
    await pool.execute(
      `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
       VALUES (?, ?, 'platform_fee', ?, 'confirmed')`,
      [battleState.lobbyId, winnerId, platformFee]
    );
  } else if (battleState.betAmount > 0 && !winnerId) {
    // Draw - refund both players from betting wallet
    battleState.refund = true;
    
    // Refund player 1
    try {
      const refund1 = await sendBettingRefund(p1.wallet, battleState.betAmount);
      refundTxHashes.push({ wallet: p1.wallet, txHash: refund1.txHash });
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status, confirmed_at)
         VALUES (?, ?, 'refund', ?, ?, 'confirmed', NOW())`,
        [battleState.lobbyId, p1.id, battleState.betAmount, refund1.txHash]
      );
    } catch (refundError) {
      console.error('Refund to player 1 failed:', refundError);
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
         VALUES (?, ?, 'refund', ?, 'failed')`,
        [battleState.lobbyId, p1.id, battleState.betAmount]
      );
    }
    
    // Refund player 2
    try {
      const refund2 = await sendBettingRefund(p2.wallet, battleState.betAmount);
      refundTxHashes.push({ wallet: p2.wallet, txHash: refund2.txHash });
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status, confirmed_at)
         VALUES (?, ?, 'refund', ?, ?, 'confirmed', NOW())`,
        [battleState.lobbyId, p2.id, battleState.betAmount, refund2.txHash]
      );
    } catch (refundError) {
      console.error('Refund to player 2 failed:', refundError);
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
         VALUES (?, ?, 'refund', ?, 'failed')`,
        [battleState.lobbyId, p2.id, battleState.betAmount]
      );
    }
  }

  // Update battle record in DB
  await pool.execute(
    `UPDATE battles SET 
     winner_id = ?, 
     total_rounds = ?, 
     platform_fee_eth = ?,
     winner_payout_eth = ?,
     payout_tx = ?,
     battle_data = ?, 
     ended_at = NOW(), 
     status = 'completed'
     WHERE lobby_id = ?`,
    [winnerId, battleState.currentRound, platformFee, winnerPayout, payoutTxHash, JSON.stringify(battleState), battleState.lobbyId]
  );

  // Update lobby in DB
  await pool.execute(
    `UPDATE battle_lobbies SET status = 'finished', ended_at = NOW() WHERE id = ?`,
    [battleState.lobbyId]
  );

  // Update player stats
  await updatePlayerStats(p1.id, winnerId === p1.id, battleState);
  await updatePlayerStats(p2.id, winnerId === p2.id, battleState);

  // Update lobby
  const lobby = await getLobby(battleState.lobbyId);
  if (lobby) {
    lobby.status = LOBBY_STATUS.FINISHED;
    await redis.setex(
      `${KEYS.LOBBY}${battleState.lobbyId}`,
      LOBBY_TTL,
      JSON.stringify(lobby)
    );
  }
  
  return {
    winnerId,
    winnerWallet,
    platformFee,
    winnerPayout,
    payoutTxHash,
    prizePool: battleState.prizePool,
    refund: battleState.refund || false,
    refundTxHashes,
  };
}

/**
 * Update player statistics after battle
 */
async function updatePlayerStats(playerId, won, battleState) {
  const player =
    battleState.player1.id === playerId
      ? battleState.player1
      : battleState.player2;
  const opponent =
    battleState.player1.id === playerId
      ? battleState.player2
      : battleState.player1;

  const damageDealt = battleState.rounds.reduce((sum, r) => {
    return (
      sum +
      (battleState.player1.id === playerId
        ? r.player1.damageDealt
        : r.player2.damageDealt)
    );
  }, 0);

  const damageReceived = battleState.rounds.reduce((sum, r) => {
    return (
      sum +
      (battleState.player1.id === playerId
        ? r.player1.damageTaken
        : r.player2.damageTaken)
    );
  }, 0);

  await pool.execute(
    `UPDATE player_stats SET 
     total_battles = total_battles + 1,
     total_wins = total_wins + ?,
     total_losses = total_losses + ?,
     win_streak = CASE WHEN ? THEN win_streak + 1 ELSE 0 END,
     best_win_streak = GREATEST(best_win_streak, CASE WHEN ? THEN win_streak + 1 ELSE 0 END),
     total_damage_dealt = total_damage_dealt + ?,
     total_damage_received = total_damage_received + ?,
     rating = rating + ?
     WHERE user_id = ?`,
    [
      won ? 1 : 0,
      won ? 0 : 1,
      won,
      won,
      damageDealt,
      damageReceived,
      won ? 25 : -15, // Simple ELO adjustment
      playerId,
    ]
  );
}

/**
 * Get list of open lobbies
 */
async function getOpenLobbies(filters = {}) {
  const lobbyIds = await redis.zrevrange(KEYS.LOBBY_LIST, 0, 100);
  const lobbies = [];

  for (const lobbyId of lobbyIds) {
    const lobby = await getLobby(lobbyId);
    if (lobby && lobby.status === LOBBY_STATUS.WAITING) {
      // Apply filters
      if (filters.betType && lobby.betType !== filters.betType) continue;
      if (filters.minBet !== undefined && lobby.betAmount < filters.minBet) continue;
      if (filters.maxBet !== undefined && lobby.betAmount > filters.maxBet) continue;
      
      lobbies.push({
        id: lobby.id,
        ownerId: lobby.ownerId,
        ownerWallet: lobby.ownerWallet,
        playerCount: lobby.players.length,
        maxPlayers: lobby.maxPlayers,
        createdAt: lobby.createdAt,
        betAmount: lobby.betAmount,
        betType: lobby.betType,
        prizePool: lobby.prizePool,
      });
    }
  }

  return lobbies;
}

/**
 * Handle player disconnection with grace period
 */
async function handlePlayerDisconnect(lobbyId, playerId) {
  const lobby = await getLobby(lobbyId);
  if (!lobby) return null;

  const gracePeriodMs = config.betting.gracePeriodMinutes * 60 * 1000;
  const expiresAt = Date.now() + gracePeriodMs;

  // Record disconnection
  await pool.execute(
    `INSERT INTO battle_disconnections (lobby_id, user_id, grace_period_expires_at)
     VALUES (?, ?, FROM_UNIXTIME(? / 1000))`,
    [lobbyId, playerId, expiresAt]
  );

  // Mark player as disconnected in lobby state
  const player = lobby.players.find(p => p.id === playerId);
  if (player) {
    player.disconnected = true;
    player.disconnectedAt = Date.now();
    player.gracePeriodExpiresAt = expiresAt;
  }

  await redis.setex(
    `${KEYS.LOBBY}${lobbyId}`,
    LOBBY_TTL,
    JSON.stringify(lobby)
  );

  return { lobby, gracePeriodMs, expiresAt };
}

/**
 * Handle player reconnection
 */
async function handlePlayerReconnect(lobbyId, playerId) {
  const lobby = await getLobby(lobbyId);
  if (!lobby) return null;

  const player = lobby.players.find(p => p.id === playerId);
  if (player && player.disconnected) {
    player.disconnected = false;
    player.disconnectedAt = null;
    player.gracePeriodExpiresAt = null;

    await pool.execute(
      `UPDATE battle_disconnections SET reconnected_at = NOW() 
       WHERE lobby_id = ? AND user_id = ? AND reconnected_at IS NULL`,
      [lobbyId, playerId]
    );

    await redis.setex(
      `${KEYS.LOBBY}${lobbyId}`,
      LOBBY_TTL,
      JSON.stringify(lobby)
    );
  }

  return lobby;
}

/**
 * Check and forfeit expired disconnections
 */
async function checkGracePeriodExpired(lobbyId, playerId) {
  const lobby = await getLobby(lobbyId);
  if (!lobby) return null;

  const player = lobby.players.find(p => p.id === playerId);
  if (player && player.disconnected && player.gracePeriodExpiresAt) {
    if (Date.now() > player.gracePeriodExpiresAt) {
      // Grace period expired - forfeit
      await pool.execute(
        `UPDATE battle_disconnections SET forfeited = TRUE 
         WHERE lobby_id = ? AND user_id = ? AND reconnected_at IS NULL`,
        [lobbyId, playerId]
      );
      return { forfeited: true, playerId };
    }
  }

  return { forfeited: false };
}

/**
 * Get available bet tiers
 */
function getBetTiers() {
  return config.betting.fixedBetTiers;
}

/**
 * Validate custom bet amount
 */
function validateBetAmount(amount) {
  if (amount < config.betting.minBetEth) {
    return { valid: false, error: `Minimum bet is ${config.betting.minBetEth} ETH` };
  }
  if (amount > config.betting.maxBetEth) {
    return { valid: false, error: `Maximum bet is ${config.betting.maxBetEth} ETH` };
  }
  return { valid: true };
}

module.exports = {
  LOBBY_STATUS,
  PLAYER_STATUS,
  BET_TYPE,
  createLobby,
  getLobby,
  joinLobby,
  leaveLobby,
  deleteLobby,
  confirmBet,
  setPlayerReady,
  startBattle,
  getBattleState,
  submitBattleAction,
  getOpenLobbies,
  handlePlayerDisconnect,
  handlePlayerReconnect,
  checkGracePeriodExpired,
  getBetTiers,
  validateBetAmount,
  // Aliases for socket handlers compatibility
  placeCard: async (battleId, walletAddress, cardIndex, position) => {
    // Place card is part of submit action
    return submitBattleAction(battleId, walletAddress, cardIndex, 'attack');
  },
  performAction: async (battleId, walletAddress, action, cardPosition, targetPosition) => {
    return submitBattleAction(battleId, walletAddress, cardPosition, action);
  },
  endTurn: async (battleId, walletAddress) => {
    const state = await getBattleState(battleId);
    return state;
  },
  surrender: async (battleId, playerId) => {
    const state = await getBattleState(battleId);
    if (!state) throw new Error('Battle not found');
    
    // Determine winner (the other player)
    const winnerId = state.player1.id === playerId 
      ? state.player2.id 
      : state.player1.id;
    const winnerWallet = state.player1.id === playerId
      ? state.player2.wallet
      : state.player1.wallet;
    
    state.status = 'finished';
    state.winnerId = winnerId;
    state.winnerWallet = winnerWallet;
    state.endedAt = Date.now();
    
    // Handle betting payout for surrenders
    let payoutTxHash = null;
    let platformFee = 0;
    let winnerPayout = 0;
    
    if (state.betAmount > 0) {
      const prizePool = state.prizePool;
      platformFee = prizePool * (config.betting.platformFeePercentage / 100);
      winnerPayout = prizePool - platformFee;
      
      try {
        const payoutResult = await sendBettingPayout(winnerWallet, winnerPayout);
        payoutTxHash = payoutResult.txHash;
        
        await pool.execute(
          `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status, confirmed_at)
           VALUES (?, ?, 'payout', ?, ?, 'confirmed', NOW())`,
          [battleId, winnerId, winnerPayout, payoutTxHash]
        );
      } catch (payoutError) {
        console.error('Surrender payout failed:', payoutError);
        await pool.execute(
          `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
           VALUES (?, ?, 'payout', ?, 'failed')`,
          [battleId, winnerId, winnerPayout]
        );
      }
      
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
         VALUES (?, ?, 'platform_fee', ?, 'confirmed')`,
        [battleId, winnerId, platformFee]
      );
    }
    
    // Update in Redis
    await redis.setex(
      `${KEYS.BATTLE_STATE}${battleId}`,
      BATTLE_TTL,
      JSON.stringify(state)
    );
    
    // Update in DB
    await pool.execute(
      `UPDATE battles SET winner_id = ?, platform_fee_eth = ?, winner_payout_eth = ?, payout_tx = ?, ended_at = NOW(), status = 'completed' WHERE lobby_id = ?`,
      [winnerId, platformFee, winnerPayout, payoutTxHash, battleId]
    );
    
    return { 
      winner: winnerId, 
      battleEnded: true,
      prizePool: state.prizePool,
      platformFee,
      winnerPayout,
      payoutTxHash,
    };
  },
  handleDisconnect: async (battleId, playerId) => {
    const state = await getBattleState(battleId);
    if (!state || state.status === 'finished') {
      return { battleEnded: false };
    }
    
    // The disconnected player forfeits
    const winnerId = state.player1.id === playerId 
      ? state.player2.id 
      : state.player1.id;
    const winnerWallet = state.player1.id === playerId
      ? state.player2.wallet
      : state.player1.wallet;
    
    state.status = 'finished';
    state.winnerId = winnerId;
    state.winnerWallet = winnerWallet;
    state.endedAt = Date.now();
    
    // Handle betting payout for disconnection forfeit
    let payoutTxHash = null;
    let platformFee = 0;
    let winnerPayout = 0;
    
    if (state.betAmount > 0) {
      const prizePool = state.prizePool;
      platformFee = prizePool * (config.betting.platformFeePercentage / 100);
      winnerPayout = prizePool - platformFee;
      
      try {
        const payoutResult = await sendBettingPayout(winnerWallet, winnerPayout);
        payoutTxHash = payoutResult.txHash;
        
        await pool.execute(
          `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, transaction_hash, status, confirmed_at)
           VALUES (?, ?, 'payout', ?, ?, 'confirmed', NOW())`,
          [battleId, winnerId, winnerPayout, payoutTxHash]
        );
      } catch (payoutError) {
        console.error('Disconnect forfeit payout failed:', payoutError);
        await pool.execute(
          `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
           VALUES (?, ?, 'payout', ?, 'failed')`,
          [battleId, winnerId, winnerPayout]
        );
      }
      
      await pool.execute(
        `INSERT INTO battle_bet_transactions (lobby_id, user_id, transaction_type, amount_eth, status)
         VALUES (?, ?, 'platform_fee', ?, 'confirmed')`,
        [battleId, winnerId, platformFee]
      );
    }
    
    await redis.setex(
      `${KEYS.BATTLE_STATE}${battleId}`,
      BATTLE_TTL,
      JSON.stringify(state)
    );
    
    await pool.execute(
      `UPDATE battles SET winner_id = ?, platform_fee_eth = ?, winner_payout_eth = ?, payout_tx = ?, ended_at = NOW(), status = 'abandoned' WHERE lobby_id = ?`,
      [winnerId, platformFee, winnerPayout, payoutTxHash, battleId]
    );
    
    return { 
      winner: winnerId, 
      battleEnded: true,
      prizePool: state.prizePool,
      platformFee,
      winnerPayout,
      payoutTxHash,
    };
  },
};
