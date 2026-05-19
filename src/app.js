require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { createServer } = require('http');
const { Server } = require('socket.io');

const config = require('./config');
const { pool, testConnection } = require('./config/database');
const { redis, testRedisConnection } = require('./config/redis');
const { initBlockchain, getProvider } = require('./config/blockchain');
const setupSocketHandlers = require('./socket/handlers');
const { verifyPrivyToken, optionalAuth } = require('./middleware/auth');

// Import routes
const authRoutes = require('./routes/auth');
const blockchainRoutes = require('./routes/blockchain');
const packsRoutes = require('./routes/packs');
const marketplaceRoutes = require('./routes/marketplace');
const battleRoutes = require('./routes/battle');
const deckRoutes = require('./routes/deck');
const cardsRoutes = require('./routes/cards');
const rpcRoutes = require('./routes/rpc');
const collectionRoutes = require('./routes/collection');

const app = express();
const httpServer = createServer(app);

// Socket.IO setup
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
  }
});

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: false,
}));
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true
}));
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', async (req, res) => {
  try {
    // Check database
    await pool.query('SELECT 1');
    
    // Check Redis
    await redis.ping();
    
    // Check blockchain
    const provider = getProvider();
    await provider.getBlockNumber();

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'connected',
        redis: 'connected',
        blockchain: 'connected'
      }
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/cards', cardsRoutes);
app.use('/api/rpc', rpcRoutes);
app.use('/api/blockchain', optionalAuth, blockchainRoutes);
app.use('/api/packs', verifyPrivyToken, packsRoutes);
app.use('/api/collection', verifyPrivyToken, collectionRoutes);
app.use('/api/marketplace', verifyPrivyToken, marketplaceRoutes);
app.use('/api/battle', verifyPrivyToken, battleRoutes);
app.use('/api/deck', verifyPrivyToken, deckRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);

  res.status(err.status || 500).json({
    success: false,
    error: config.nodeEnv === 'production' 
      ? 'Internal server error' 
      : err.message
  });
});

// Initialize and start server
async function startServer() {
  try {
    console.log('Starting Warborn Backend Server...');
    console.log(`Environment: ${config.nodeEnv}`);
    console.log(`Network: ${config.network}`);

    // Test database connection
    console.log('Testing database connection...');
    await testConnection();
    console.log('Database connected successfully');

    // Test Redis connection
    console.log('Testing Redis connection...');
    await testRedisConnection();
    console.log('Redis connected successfully');

    // Initialize blockchain
    console.log('Initializing blockchain connection...');
    await initBlockchain();
    console.log('Blockchain initialized successfully');

    // Setup Socket.IO handlers
    setupSocketHandlers(io);
    console.log('Socket.IO handlers initialized');

    // Start HTTP server
    httpServer.listen(config.port, () => {
      console.log(`Server running on port ${config.port}`);
      console.log(`Health check: http://localhost:${config.port}/health`);
    });

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  
  httpServer.close(() => {
    console.log('HTTP server closed');
  });

  await pool.end();
  console.log('Database pool closed');

  redis.disconnect();
  console.log('Redis disconnected');

  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received. Shutting down gracefully...');
  
  httpServer.close(() => {
    console.log('HTTP server closed');
  });

  await pool.end();
  console.log('Database pool closed');

  redis.disconnect();
  console.log('Redis disconnected');

  process.exit(0);
});

// Start the server
startServer();

module.exports = { app, httpServer, io };
