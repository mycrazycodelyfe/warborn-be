# Warborn GameFi Backend

Backend API for Warborn TCG NFT GameFi on Base Chain.

## Prerequisites

- Node.js v20.19.6
- MySQL 8.0+
- Redis 7.0+
- QuickNode RPC endpoint

## Setup

1. Copy environment file:
```bash
cp .env.example .env
```

2. Fill in your `.env` with:
   - QuickNode RPC URLs (testnet/mainnet)
   - MySQL credentials
   - Redis credentials
   - Deployed contract addresses
   - Deployer wallet private key
   - Treasury wallet address
   - Privy credentials
   - JWT secret

3. Run the SQL schema on your MySQL database:
```bash
mysql -u your_user -p your_database < sql/schema.sql
```

4. Install dependencies:
```bash
npm install
```

5. Start the server:
```bash
# Development
npm run dev

# Production
npm start
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login with Privy token
- `GET /api/auth/me` - Get current user
- `GET /api/auth/nonce/:address` - Get nonce for wallet signature

### Blockchain
- `GET /api/blockchain/balance/:address` - Get $WAR balance
- `GET /api/blockchain/nft/:address` - Get user NFTs
- `GET /api/blockchain/eligibility/:address` - Check free mint eligibility

### Packs
- `POST /api/packs/free/claim` - Claim free pack
- `POST /api/packs/open/:packId` - Open a pack
- `POST /api/packs/buy` - Buy a pack
- `GET /api/packs/user` - Get user packs
- `POST /api/packs/mint/:packId` - Mint NFTs from opened pack

### Marketplace
- `GET /api/marketplace/listings` - Get all listings
- `POST /api/marketplace/list` - List NFT for sale
- `POST /api/marketplace/buy/:listingId` - Buy listed NFT
- `POST /api/marketplace/cancel/:listingId` - Cancel listing
- `GET /api/marketplace/user/listings` - Get user listings
- `GET /api/marketplace/user/purchases` - Get user purchases

### Battle
- `GET /api/battle/lobbies` - Get active lobbies
- `GET /api/battle/history` - Get battle history

### Deck
- `GET /api/deck` - Get user decks
- `POST /api/deck` - Create deck
- `PUT /api/deck/:deckId` - Update deck
- `DELETE /api/deck/:deckId` - Delete deck

## WebSocket Events

### Lobby
- `lobby:browse` - Browse available lobbies
- `lobby:create` - Create new lobby
- `lobby:join` - Join existing lobby
- `lobby:leave` - Leave lobby
- `lobby:ready` - Toggle ready status
- `lobby:start` - Start battle (owner only)

### Battle
- `battle:place_card` - Place card on battlefield
- `battle:action` - Attack or defend
- `battle:end_turn` - End current turn
- `battle:surrender` - Surrender battle

### Chat
- `chat:join_global` - Join global chat
- `chat:send` - Send message

## Pack Types & Rarities

| Pack Type | Price | Common | Uncommon | Rare | Legendary |
|-----------|-------|--------|----------|------|-----------|
| Free | 0 ETH | 100% | 0% | 0% | 0% |
| Beginner | 0.05 ETH | 99% | 1% | 0% | 0% |
| Loyalist | 0.25 ETH | 95% | 4.9% | 0.1% | 0% |
| Legendary | 1 ETH | 95% | 4.8% | 0.19999% | 0.00001% |

## Free Mint Eligibility

Users holding 0.1%+ of $WAR supply can claim one free pack per week. The system checks:
1. Current $WAR balance >= 0.1% supply
2. No free mint in the last 7 days
3. Transfer history validation (prevents exploit via token transfers)
