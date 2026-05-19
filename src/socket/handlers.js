const jwt = require('jsonwebtoken');
const config = require('../config');
const battleService = require('../services/battleService');
const chatService = require('../services/chatService');

/**
 * Socket.IO handlers for real-time battle and chat
 */
function setupSocketHandlers(io) {
  // Authentication middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwt.secret);
      socket.userId = decoded.userId;
      socket.walletAddress = decoded.walletAddress;
      
      next();
    } catch (error) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.walletAddress}`);

    // ==================== LOBBY EVENTS ====================

    // Join lobby browser room (to receive lobby updates)
    socket.on('lobby:browse', async () => {
      socket.join('lobby-browser');
      
      try {
        const lobbies = await battleService.getOpenLobbies();
        socket.emit('lobby:list', lobbies);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Leave lobby browser
    socket.on('lobby:browse:leave', () => {
      socket.leave('lobby-browser');
    });

    // Create a new lobby
    socket.on('lobby:create', async (data) => {
      try {
        const { deckId, betAmount = 0, betType = 'free' } = data;
        
        const lobby = await battleService.createLobby(
          socket.userId,
          socket.walletAddress,
          deckId,
          betAmount,
          betType
        );

        // Join the lobby room
        socket.join(`lobby:${lobby.id}`);
        socket.currentLobby = lobby.id;

        socket.emit('lobby:created', lobby);

        // Broadcast to lobby browser
        io.to('lobby-browser').emit('lobby:new', lobby);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Join an existing lobby
    socket.on('lobby:join', async (data) => {
      try {
        const { lobbyId, deckId } = data;

        const lobby = await battleService.joinLobby(
          lobbyId,
          socket.userId,
          socket.walletAddress,
          deckId
        );

        // Join the lobby room
        socket.join(`lobby:${lobbyId}`);
        socket.currentLobby = lobbyId;

        // Notify all players in lobby
        io.to(`lobby:${lobbyId}`).emit('lobby:player_joined', {
          lobbyId,
          player: socket.walletAddress,
          lobby
        });

        // Update lobby browser
        io.to('lobby-browser').emit('lobby:updated', lobby);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Leave lobby
    socket.on('lobby:leave', async () => {
      try {
        if (!socket.currentLobby) {
          return socket.emit('error', { message: 'Not in a lobby' });
        }

        const result = await battleService.leaveLobby(
          socket.currentLobby,
          socket.userId
        );

        socket.leave(`lobby:${socket.currentLobby}`);

        // Notify remaining players
        io.to(`lobby:${socket.currentLobby}`).emit('lobby:player_left', {
          lobbyId: socket.currentLobby,
          player: socket.walletAddress,
          lobby: result.lobby
        });

        // Update lobby browser
        if (result.deleted) {
          io.to('lobby-browser').emit('lobby:removed', socket.currentLobby);
        } else {
          io.to('lobby-browser').emit('lobby:updated', result.lobby);
        }

        socket.currentLobby = null;
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Confirm bet deposit
    socket.on('lobby:confirm_bet', async (data) => {
      try {
        const { txHash } = data;

        if (!socket.currentLobby) {
          return socket.emit('error', { message: 'Not in a lobby' });
        }

        const lobby = await battleService.confirmBet(
          socket.currentLobby,
          socket.userId,
          txHash
        );

        io.to(`lobby:${socket.currentLobby}`).emit('lobby:bet_confirmed', {
          player: socket.walletAddress,
          txHash,
          lobby
        });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Toggle ready status
    socket.on('lobby:ready', async (data) => {
      try {
        const { isReady } = data;

        if (!socket.currentLobby) {
          return socket.emit('error', { message: 'Not in a lobby' });
        }

        const lobby = await battleService.setPlayerReady(
          socket.currentLobby,
          socket.userId,
          isReady
        );

        io.to(`lobby:${socket.currentLobby}`).emit('lobby:ready_changed', {
          player: socket.walletAddress,
          isReady,
          lobby
        });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Start battle (owner only)
    socket.on('lobby:start', async () => {
      try {
        if (!socket.currentLobby) {
          return socket.emit('error', { message: 'Not in a lobby' });
        }

        const result = await battleService.startBattle(
          socket.currentLobby,
          socket.userId
        );

        // Notify all players
        io.to(`lobby:${socket.currentLobby}`).emit('battle:started', {
          lobby: result.lobby,
          battleState: result.battleState,
        });

        // Update lobby browser
        io.to('lobby-browser').emit('lobby:removed', socket.currentLobby);

        // Move all players to battle room (battleId = lobbyId)
        const battleId = result.battleState.lobbyId;
        const sockets = await io.in(`lobby:${socket.currentLobby}`).fetchSockets();
        for (const s of sockets) {
          s.join(`battle:${battleId}`);
          s.currentBattle = battleId;
          s.leave(`lobby:${socket.currentLobby}`);
        }
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // ==================== BATTLE EVENTS ====================

    // Place card on battlefield
    socket.on('battle:place_card', async (data) => {
      try {
        const { cardIndex, position } = data;

        if (!socket.currentBattle) {
          return socket.emit('error', { message: 'Not in a battle' });
        }

        const result = await battleService.placeCard(
          socket.currentBattle,
          socket.userId,
          cardIndex,
          position
        );

        io.to(`battle:${socket.currentBattle}`).emit('battle:card_placed', result);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Perform action (attack or defend)
    socket.on('battle:action', async (data) => {
      try {
        const { action, cardPosition, targetPosition } = data;

        if (!socket.currentBattle) {
          return socket.emit('error', { message: 'Not in a battle' });
        }

        const result = await battleService.performAction(
          socket.currentBattle,
          socket.userId,
          action,
          cardPosition,
          targetPosition
        );

        io.to(`battle:${socket.currentBattle}`).emit('battle:action_performed', result);

        // Check if battle ended
        if (result.battleEnded) {
          io.to(`battle:${socket.currentBattle}`).emit('battle:ended', {
            winner: result.winner,
            winnerWallet: result.winnerWallet,
            payout: {
              prizePool: result.prizePool,
              platformFee: result.platformFee,
              winnerPayout: result.winnerPayout,
              payoutTxHash: result.payoutTxHash,
              refund: result.refund,
              refundTxHashes: result.refundTxHashes,
            }
          });

          // Clean up battle room
          const sockets = await io.in(`battle:${socket.currentBattle}`).fetchSockets();
          for (const s of sockets) {
            s.leave(`battle:${socket.currentBattle}`);
            s.currentBattle = null;
          }
        }
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // End turn
    socket.on('battle:end_turn', async () => {
      try {
        if (!socket.currentBattle) {
          return socket.emit('error', { message: 'Not in a battle' });
        }

        const result = await battleService.endTurn(
          socket.currentBattle,
          socket.userId
        );

        io.to(`battle:${socket.currentBattle}`).emit('battle:turn_ended', result);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Surrender
    socket.on('battle:surrender', async () => {
      try {
        if (!socket.currentBattle) {
          return socket.emit('error', { message: 'Not in a battle' });
        }

        const result = await battleService.surrender(
          socket.currentBattle,
          socket.userId
        );

        io.to(`battle:${socket.currentBattle}`).emit('battle:ended', {
          winner: result.winner,
          surrendered: socket.walletAddress,
          payout: {
            prizePool: result.prizePool,
            platformFee: result.platformFee,
            winnerPayout: result.winnerPayout,
            payoutTxHash: result.payoutTxHash,
          }
        });

        // Clean up battle room
        const sockets = await io.in(`battle:${socket.currentBattle}`).fetchSockets();
        for (const s of sockets) {
          s.leave(`battle:${socket.currentBattle}`);
          s.currentBattle = null;
        }
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Reconnect to battle (after disconnect during grace period)
    socket.on('battle:reconnect', async (data) => {
      try {
        const { battleId } = data;

        const lobby = await battleService.handlePlayerReconnect(
          battleId,
          socket.userId
        );

        if (lobby) {
          socket.join(`battle:${battleId}`);
          socket.currentBattle = battleId;

          const battleState = await battleService.getBattleState(battleId);

          io.to(`battle:${battleId}`).emit('battle:player_reconnected', {
            playerId: socket.userId,
            wallet: socket.walletAddress,
          });

          socket.emit('battle:state', battleState);
        } else {
          socket.emit('error', { message: 'Battle not found or already ended' });
        }
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // ==================== CHAT EVENTS ====================

    // Join global chat
    socket.on('chat:join_global', async () => {
      socket.join('chat:global');
      
      try {
        const messages = await chatService.getRecentMessages('global');
        socket.emit('chat:history', { room: 'global', messages });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Leave global chat
    socket.on('chat:leave_global', () => {
      socket.leave('chat:global');
    });

    // Send chat message
    socket.on('chat:send', async (data) => {
      try {
        const { room, message } = data;

        // Validate room access
        if (room === 'global') {
          // Global chat is open to all
        } else if (room.startsWith('lobby:')) {
          const lobbyId = room.replace('lobby:', '');
          if (socket.currentLobby !== lobbyId) {
            return socket.emit('error', { message: 'Not in this lobby' });
          }
        } else {
          return socket.emit('error', { message: 'Invalid chat room' });
        }

        const savedMessage = await chatService.saveMessage(
          room,
          socket.userId,
          message
        );

        io.to(`chat:${room}`).emit('chat:message', savedMessage);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // ==================== DISCONNECT ====================

    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${socket.walletAddress}`);

      // Handle lobby disconnect
      if (socket.currentLobby) {
        try {
          const result = await battleService.leaveLobby(
            socket.currentLobby,
            socket.userId
          );

          io.to(`lobby:${socket.currentLobby}`).emit('lobby:player_left', {
            lobbyId: socket.currentLobby,
            player: socket.walletAddress,
            lobby: result.lobby,
            disconnected: true
          });

          if (result.deleted) {
            io.to('lobby-browser').emit('lobby:removed', socket.currentLobby);
          } else {
            io.to('lobby-browser').emit('lobby:updated', result.lobby);
          }
        } catch (error) {
          console.error('Error handling lobby disconnect:', error);
        }
      }

      // Handle battle disconnect with grace period
      if (socket.currentBattle) {
        try {
          // Start grace period instead of immediate forfeit
          const disconnectResult = await battleService.handlePlayerDisconnect(
            socket.currentBattle,
            socket.userId
          );

          if (disconnectResult) {
            io.to(`battle:${socket.currentBattle}`).emit('battle:player_disconnected', {
              playerId: socket.userId,
              wallet: socket.walletAddress,
              gracePeriodMs: disconnectResult.gracePeriodMs,
              expiresAt: disconnectResult.expiresAt,
            });

            // Set timeout to check grace period expiry
            setTimeout(async () => {
              const expiry = await battleService.checkGracePeriodExpired(
                socket.currentBattle,
                socket.userId
              );
              
              if (expiry && expiry.forfeited) {
                const result = await battleService.handleDisconnect(
                  socket.currentBattle,
                  socket.userId
                );

                if (result.battleEnded) {
                  io.to(`battle:${socket.currentBattle}`).emit('battle:ended', {
                    winner: result.winner,
                    disconnected: socket.walletAddress,
                    forfeit: true,
                    payout: {
                      prizePool: result.prizePool,
                      platformFee: result.platformFee,
                      winnerPayout: result.winnerPayout,
                      payoutTxHash: result.payoutTxHash,
                    }
                  });
                }
              }
            }, disconnectResult.gracePeriodMs);
          }
        } catch (error) {
          console.error('Error handling battle disconnect:', error);
        }
      }
    });
  });
}

module.exports = setupSocketHandlers;
