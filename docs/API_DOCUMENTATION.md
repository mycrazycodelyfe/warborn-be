# Warborn Backend API Documentation

**Base URL:** `http://localhost:3001/api`

**WebSocket URL:** `ws://localhost:3001`

---

## Table of Contents

1. [Authentication](#authentication)
2. [Blockchain](#blockchain)
3. [Packs](#packs)
4. [Marketplace](#marketplace)
5. [Battle](#battle)
6. [Deck](#deck)
7. [WebSocket Events](#websocket-events)

---

## Authentication

All protected endpoints require the `Authorization` header with a Bearer token from Privy.

```
Authorization: Bearer <privy_access_token>
```

### POST /api/auth/login

Login or register a user with Privy wallet authentication.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "walletAddress": "0x1234567890abcdef1234567890abcdef12345678"
}
```

**Response (200):**
```json
{
  "success": true,
  "user": {
    "id": 1,
    "wallet_address": "0x1234567890abcdef1234567890abcdef12345678",
    "username": null,
    "avatar_url": null,
    "created_at": "2024-01-15T10:30:00.000Z",
    "last_login": "2024-01-15T10:30:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "isNewUser": true
}
```

---

### GET /api/auth/me

Get current authenticated user information.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "user": {
    "id": 1,
    "wallet_address": "0x1234567890abcdef1234567890abcdef12345678",
    "username": "WarriorX",
    "avatar_url": "https://example.com/avatar.png",
    "created_at": "2024-01-15T10:30:00.000Z",
    "last_login": "2024-01-15T12:00:00.000Z"
  }
}
```

---

### PUT /api/auth/profile

Update user profile.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "username": "WarriorX",
  "avatarUrl": "https://example.com/avatar.png"
}
```

**Response (200):**
```json
{
  "success": true,
  "user": {
    "id": 1,
    "wallet_address": "0x1234567890abcdef1234567890abcdef12345678",
    "username": "WarriorX",
    "avatar_url": "https://example.com/avatar.png",
    "created_at": "2024-01-15T10:30:00.000Z",
    "last_login": "2024-01-15T12:00:00.000Z"
  }
}
```

---

### POST /api/auth/logout

Logout user (invalidate session).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

## Blockchain

### GET /api/blockchain/network-info

Get current blockchain network information.

**Response (200):**
```json
{
  "network": "base-sepolia",
  "chainId": 84532,
  "nftContractAddress": "0xNFT_CONTRACT_ADDRESS",
  "warTokenAddress": "0xWAR_TOKEN_ADDRESS",
  "treasuryAddress": "0xTREASURY_ADDRESS",
  "bettingWallet": "0xBETTING_WALLET_ADDRESS"
}
```

---

### GET /api/blockchain/war-balance/:address

Get $WAR token balance for a wallet address.

**Parameters:**
- `address` (path) - Wallet address

**Response (200):**
```json
{
  "address": "0x1234567890abcdef1234567890abcdef12345678",
  "balance": "1500000000000000000000",
  "balanceFormatted": "1500.0",
  "symbol": "WAR",
  "decimals": 18
}
```

---

### GET /api/blockchain/free-mint-eligibility

Check if the authenticated user is eligible for free weekly mint.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200) - Eligible:**
```json
{
  "eligible": true,
  "reason": "User holds sufficient $WAR tokens",
  "warBalance": "1500000000000000000000",
  "warBalanceFormatted": "1500.0",
  "requiredBalance": "1000000000000000000000",
  "requiredBalanceFormatted": "1000.0",
  "holdingPercentage": "0.15",
  "nextEligibleDate": null,
  "lastMintDate": null
}
```

**Response (200) - Not Eligible (Insufficient Balance):**
```json
{
  "eligible": false,
  "reason": "Insufficient $WAR balance. Need 0.1% of total supply.",
  "warBalance": "500000000000000000000",
  "warBalanceFormatted": "500.0",
  "requiredBalance": "1000000000000000000000",
  "requiredBalanceFormatted": "1000.0",
  "holdingPercentage": "0.05",
  "nextEligibleDate": null,
  "lastMintDate": null
}
```

**Response (200) - Not Eligible (Already Minted This Week):**
```json
{
  "eligible": false,
  "reason": "Already claimed free mint this week",
  "warBalance": "1500000000000000000000",
  "warBalanceFormatted": "1500.0",
  "requiredBalance": "1000000000000000000000",
  "requiredBalanceFormatted": "1000.0",
  "holdingPercentage": "0.15",
  "nextEligibleDate": "2024-01-22T00:00:00.000Z",
  "lastMintDate": "2024-01-15T10:30:00.000Z"
}
```

**Response (200) - Not Eligible (Received From Already-Minted Wallet):**
```json
{
  "eligible": false,
  "reason": "Tokens received from wallet that already minted this week",
  "warBalance": "1500000000000000000000",
  "warBalanceFormatted": "1500.0",
  "requiredBalance": "1000000000000000000000",
  "requiredBalanceFormatted": "1000.0",
  "holdingPercentage": "0.15",
  "nextEligibleDate": "2024-01-22T00:00:00.000Z",
  "lastMintDate": null,
  "blockedBy": "0xSENDER_WALLET_ADDRESS"
}
```

---

### GET /api/blockchain/nft-balance/:cardId

Get user's NFT balance for a specific card.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `cardId` (path) - Card ID

**Response (200):**
```json
{
  "cardId": 1,
  "balance": "3",
  "address": "0x1234567890abcdef1234567890abcdef12345678"
}
```

---

### POST /api/blockchain/nft-balances

Get user's NFT balances for multiple cards.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "cardIds": [1, 2, 3, 4, 5]
}
```

**Response (200):**
```json
{
  "address": "0x1234567890abcdef1234567890abcdef12345678",
  "balances": {
    "1": "3",
    "2": "1",
    "3": "0",
    "4": "2",
    "5": "1"
  }
}
```

---

### GET /api/blockchain/card/:cardId

Get card metadata from NFT contract.

**Parameters:**
- `cardId` (path) - Card ID

**Response (200):**
```json
{
  "cardId": 1,
  "name": "Fire Dragon",
  "description": "A powerful fire-breathing dragon",
  "image": "ipfs://QmXxx.../1.png",
  "attributes": {
    "rarity": "rare",
    "attack": 85,
    "defense": 60,
    "health": 100,
    "element": "fire"
  }
}
```

---

### GET /api/blockchain/cards

Get all available cards from database.

**Query Parameters:**
- `rarity` (optional) - Filter by rarity: "common", "uncommon", "rare", "legendary"
- `limit` (optional) - Number of results (default: 50)
- `offset` (optional) - Pagination offset (default: 0)

**Response (200):**
```json
{
  "cards": [
    {
      "id": 1,
      "token_id": 1,
      "name": "Fire Dragon",
      "description": "A powerful fire-breathing dragon",
      "image_url": "ipfs://QmXxx.../1.png",
      "rarity": "rare",
      "attack": 85,
      "defense": 60,
      "health": 100,
      "element": "fire",
      "created_at": "2024-01-01T00:00:00.000Z"
    }
  ],
  "total": 100,
  "limit": 50,
  "offset": 0
}
```

---

### GET /api/blockchain/user-inventory

Get user's complete NFT inventory from database.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "inventory": [
    {
      "id": 1,
      "card_id": 1,
      "token_id": 1,
      "name": "Fire Dragon",
      "rarity": "rare",
      "attack": 85,
      "defense": 60,
      "health": 100,
      "image_url": "ipfs://QmXxx.../1.png",
      "quantity": 3,
      "minted_at": "2024-01-15T10:30:00.000Z"
    }
  ],
  "totalCards": 15
}
```

---

## Packs

### GET /api/packs/types

Get all available pack types.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "packs": [
    {
      "id": 1,
      "name": "free",
      "description": "Weekly free pack for $WAR holders",
      "price_eth": "0",
      "cards_per_pack": 3,
      "common_chance": 1.0,
      "uncommon_chance": 0,
      "rare_chance": 0,
      "legendary_chance": 0,
      "is_free": true
    },
    {
      "id": 2,
      "name": "beginner",
      "description": "Beginner Pack - Great for starters (99% common, 1% uncommon)",
      "price_eth": "0.05",
      "cards_per_pack": 3,
      "common_chance": 0.99,
      "uncommon_chance": 0.01,
      "rare_chance": 0,
      "legendary_chance": 0,
      "is_free": false
    },
    {
      "id": 3,
      "name": "loyalist",
      "description": "Loyalist Pack - Better odds (95% common, 4.9% uncommon, 0.1% rare)",
      "price_eth": "0.25",
      "cards_per_pack": 3,
      "common_chance": 0.95,
      "uncommon_chance": 0.049,
      "rare_chance": 0.001,
      "legendary_chance": 0,
      "is_free": false
    },
    {
      "id": 4,
      "name": "legendary",
      "description": "Legendary Pack - Chase the rarest",
      "price_eth": "1",
      "cards_per_pack": 3,
      "common_chance": 0.95,
      "uncommon_chance": 0.048,
      "rare_chance": 0.0019999,
      "legendary_chance": 0.0000001,
      "is_free": false
    }
  ]
}
```

---

### POST /api/packs/claim-free

Claim weekly free pack (requires $WAR holding).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "success": true,
  "pack": {
    "id": 1,
    "user_id": 1,
    "pack_type": "free",
    "status": "unopened",
    "created_at": "2024-01-15T10:30:00.000Z"
  },
  "message": "Free pack claimed successfully"
}
```

**Response (400) - Not Eligible:**
```json
{
  "error": "Not eligible for free pack",
  "reason": "Insufficient $WAR balance. Need 0.1% of total supply."
}
```

---

### POST /api/packs/purchase

Purchase a pack with ETH.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "packType": "beginner",
  "txHash": "0xTRANSACTION_HASH"
}
```

**Response (200):**
```json
{
  "success": true,
  "pack": {
    "id": 2,
    "user_id": 1,
    "pack_type": "beginner",
    "status": "unopened",
    "tx_hash": "0xTRANSACTION_HASH",
    "price_paid": "0.05",
    "created_at": "2024-01-15T10:35:00.000Z"
  },
  "message": "Pack purchased successfully"
}
```

---

### GET /api/packs/my-packs

Get all packs owned by the user.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Query Parameters:**
- `status` (optional) - Filter by status: "unopened", "opened"

**Response (200):**
```json
{
  "packs": [
    {
      "id": 1,
      "pack_type": "free",
      "status": "unopened",
      "created_at": "2024-01-15T10:30:00.000Z",
      "opened_at": null
    },
    {
      "id": 2,
      "pack_type": "beginner",
      "status": "opened",
      "created_at": "2024-01-15T10:35:00.000Z",
      "opened_at": "2024-01-15T10:40:00.000Z"
    }
  ],
  "total": 2
}
```

---

### POST /api/packs/:packId/open

Open a pack and reveal cards.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `packId` (path) - Pack ID

**Response (200):**
```json
{
  "success": true,
  "cards": [
    {
      "id": 1,
      "card_id": 5,
      "name": "Stone Golem",
      "rarity": "common",
      "attack": 40,
      "defense": 80,
      "health": 120,
      "image_url": "ipfs://QmXxx.../5.png"
    },
    {
      "id": 2,
      "card_id": 12,
      "name": "Wind Sprite",
      "rarity": "common",
      "attack": 50,
      "defense": 30,
      "health": 60,
      "image_url": "ipfs://QmXxx.../12.png"
    },
    {
      "id": 3,
      "card_id": 8,
      "name": "Shadow Assassin",
      "rarity": "uncommon",
      "attack": 75,
      "defense": 25,
      "health": 70,
      "image_url": "ipfs://QmXxx.../8.png"
    }
  ],
  "packId": 1,
  "message": "Pack opened successfully! Cards are ready to mint."
}
```

---

### GET /api/packs/:packId/cards

Get cards from an opened pack (unminted).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `packId` (path) - Pack ID

**Response (200):**
```json
{
  "packId": 1,
  "cards": [
    {
      "id": 1,
      "card_id": 5,
      "name": "Stone Golem",
      "rarity": "common",
      "attack": 40,
      "defense": 80,
      "health": 120,
      "image_url": "ipfs://QmXxx.../5.png",
      "is_minted": false
    }
  ],
  "totalCards": 3,
  "mintedCards": 2
}
```

---

### POST /api/packs/:packId/mint/:cardIndex

Mint a specific card from an opened pack.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `packId` (path) - Pack ID
- `cardIndex` (path) - Card index in pack (0, 1, or 2)

**Response (200):**
```json
{
  "success": true,
  "nft": {
    "id": 1,
    "token_id": 101,
    "card_id": 5,
    "name": "Stone Golem",
    "rarity": "common",
    "tx_hash": "0xMINT_TRANSACTION_HASH"
  },
  "message": "NFT minted successfully"
}
```

---

### POST /api/packs/:packId/mint-all

Mint all cards from an opened pack.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `packId` (path) - Pack ID

**Response (200):**
```json
{
  "success": true,
  "nfts": [
    {
      "id": 1,
      "token_id": 101,
      "card_id": 5,
      "name": "Stone Golem",
      "tx_hash": "0xMINT_TX_1"
    },
    {
      "id": 2,
      "token_id": 102,
      "card_id": 12,
      "name": "Wind Sprite",
      "tx_hash": "0xMINT_TX_2"
    },
    {
      "id": 3,
      "token_id": 103,
      "card_id": 8,
      "name": "Shadow Assassin",
      "tx_hash": "0xMINT_TX_3"
    }
  ],
  "message": "All cards minted successfully"
}
```

---

## Marketplace

### GET /api/marketplace/listings

Get all active marketplace listings.

**Query Parameters:**
- `rarity` (optional) - Filter by rarity
- `minPrice` (optional) - Minimum price in ETH
- `maxPrice` (optional) - Maximum price in ETH
- `sortBy` (optional) - Sort by: "price_asc", "price_desc", "newest", "oldest"
- `limit` (optional) - Number of results (default: 20)
- `offset` (optional) - Pagination offset (default: 0)

**Response (200):**
```json
{
  "listings": [
    {
      "id": 1,
      "nft_id": 5,
      "token_id": 101,
      "seller_id": 2,
      "seller_address": "0xSELLER_ADDRESS",
      "seller_username": "Player123",
      "price_eth": "0.5",
      "card": {
        "id": 5,
        "name": "Fire Dragon",
        "rarity": "rare",
        "attack": 85,
        "defense": 60,
        "health": 100,
        "image_url": "ipfs://QmXxx.../5.png"
      },
      "status": "active",
      "created_at": "2024-01-15T10:30:00.000Z"
    }
  ],
  "total": 50,
  "limit": 20,
  "offset": 0
}
```

---

### GET /api/marketplace/listings/:listingId

Get a specific listing.

**Parameters:**
- `listingId` (path) - Listing ID

**Response (200):**
```json
{
  "listing": {
    "id": 1,
    "nft_id": 5,
    "token_id": 101,
    "seller_id": 2,
    "seller_address": "0xSELLER_ADDRESS",
    "seller_username": "Player123",
    "price_eth": "0.5",
    "card": {
      "id": 5,
      "name": "Fire Dragon",
      "rarity": "rare",
      "attack": 85,
      "defense": 60,
      "health": 100,
      "image_url": "ipfs://QmXxx.../5.png"
    },
    "status": "active",
    "created_at": "2024-01-15T10:30:00.000Z"
  }
}
```

---

### POST /api/marketplace/list

List an NFT for sale.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "nftId": 5,
  "priceEth": "0.5"
}
```

**Response (200):**
```json
{
  "success": true,
  "listing": {
    "id": 1,
    "nft_id": 5,
    "token_id": 101,
    "seller_id": 1,
    "price_eth": "0.5",
    "status": "pending_transfer"
  },
  "message": "Listing created. NFT transfer to escrow pending.",
  "escrowAddress": "0xTREASURY_ADDRESS"
}
```

---

### POST /api/marketplace/list/:listingId/confirm-transfer

Confirm NFT transfer to escrow (after user transfers NFT to treasury).

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `listingId` (path) - Listing ID

**Request Body:**
```json
{
  "txHash": "0xTRANSFER_TX_HASH"
}
```

**Response (200):**
```json
{
  "success": true,
  "listing": {
    "id": 1,
    "status": "active",
    "escrow_tx_hash": "0xTRANSFER_TX_HASH"
  },
  "message": "NFT transfer confirmed. Listing is now active."
}
```

---

### POST /api/marketplace/buy/:listingId

Buy a listed NFT.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `listingId` (path) - Listing ID

**Request Body:**
```json
{
  "txHash": "0xPAYMENT_TX_HASH"
}
```

**Response (200):**
```json
{
  "success": true,
  "purchase": {
    "listing_id": 1,
    "nft_id": 5,
    "token_id": 101,
    "price_eth": "0.5",
    "platform_fee": "0.01",
    "seller_receives": "0.49",
    "nft_transfer_tx": "0xNFT_TRANSFER_TX"
  },
  "message": "Purchase successful! NFT transferred to your wallet."
}
```

---

### POST /api/marketplace/cancel/:listingId

Cancel a listing (seller only).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `listingId` (path) - Listing ID

**Response (200):**
```json
{
  "success": true,
  "message": "Listing cancelled. NFT returned to your wallet.",
  "returnTxHash": "0xRETURN_TX_HASH"
}
```

---

### GET /api/marketplace/my-listings

Get current user's listings.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Query Parameters:**
- `status` (optional) - Filter by status: "active", "sold", "cancelled", "pending_transfer"

**Response (200):**
```json
{
  "listings": [
    {
      "id": 1,
      "nft_id": 5,
      "token_id": 101,
      "price_eth": "0.5",
      "status": "active",
      "card": {
        "name": "Fire Dragon",
        "rarity": "rare",
        "image_url": "ipfs://QmXxx.../5.png"
      },
      "created_at": "2024-01-15T10:30:00.000Z"
    }
  ],
  "total": 5
}
```

---

### GET /api/marketplace/my-purchases

Get current user's purchase history.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "purchases": [
    {
      "id": 1,
      "listing_id": 5,
      "nft_id": 10,
      "token_id": 205,
      "price_eth": "0.3",
      "seller_address": "0xSELLER",
      "card": {
        "name": "Ice Mage",
        "rarity": "uncommon",
        "image_url": "ipfs://QmXxx.../10.png"
      },
      "purchased_at": "2024-01-15T12:00:00.000Z"
    }
  ],
  "total": 3
}
```

---

## Battle

### Betting System

The battle system supports ETH betting between players:

- **Free Lobbies**: No bet required (betAmount = 0)
- **Fixed Tier Bets**: Predefined amounts: 0.01, 0.05, 0.1, 0.5, 1 ETH
- **Custom Bets**: Any amount between 0.01 and 10 ETH
- **Platform Fee**: 5% taken from winner's prize pool
- **Grace Period**: 3 minutes for disconnected players to reconnect before forfeiting

**Betting Flow:**
1. Player creates/joins paid lobby
2. Player sends bet ETH to **betting wallet** address (returned in API response)
3. Player calls `confirm-bet` with transaction hash
4. Battle proceeds, winner is determined
5. **Betting wallet automatically sends payout** to winner (prize pool minus 5% fee)
6. In case of draw, both players receive automatic refunds

### GET /api/battle/bet-tiers

Get available bet tiers and betting configuration.

**Response (200):**
```json
{
  "tiers": [0, 0.01, 0.05, 0.1, 0.5, 1],
  "minCustomBet": 0.01,
  "maxCustomBet": 10,
  "platformFeePercentage": 5,
  "bettingWallet": "0xBETTING_WALLET_ADDRESS"
}
```

---

### GET /api/battle/lobbies

Get all open lobbies with optional filters.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Query Parameters:**
- `betType` (optional) - Filter by bet type: "free", "fixed", "custom"
- `minBet` (optional) - Minimum bet amount in ETH
- `maxBet` (optional) - Maximum bet amount in ETH

**Response (200):**
```json
{
  "lobbies": [
    {
      "id": "lobby_abc123",
      "ownerId": 2,
      "ownerWallet": "0xOWNER_ADDRESS",
      "playerCount": 1,
      "maxPlayers": 2,
      "betAmount": 0.1,
      "betType": "fixed",
      "prizePool": 0.1,
      "createdAt": 1705312200000
    }
  ]
}
```

---

### POST /api/battle/lobby/create

Create a new battle lobby with optional betting.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "deckId": 1,
  "betAmount": 0.1,
  "betType": "fixed"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| deckId | number | Yes | ID of the deck to use |
| betAmount | number | No | Bet amount in ETH (default: 0) |
| betType | string | No | "free", "fixed", or "custom" (default: "free") |

**Response (200):**
```json
{
  "success": true,
  "message": "Lobby created",
  "lobby": {
    "id": "lobby_xyz789",
    "ownerId": 1,
    "ownerWallet": "0xYOUR_ADDRESS",
    "status": "waiting",
    "betAmount": 0.1,
    "betType": "fixed",
    "prizePool": 0,
    "players": [
      {
        "id": 1,
        "wallet": "0xYOUR_ADDRESS",
        "deckId": 1,
        "status": "not_ready",
        "isOwner": true,
        "betStatus": "pending",
        "betTxHash": null
      }
    ]
  },
  "betInfo": {
    "betAmount": 0.1,
    "betType": "fixed",
    "bettingWallet": "0xBETTING_WALLET_ADDRESS"
  }
}
```

---

### POST /api/battle/lobby/:lobbyId/join

Join an existing lobby.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `lobbyId` (path) - Lobby ID

**Request Body:**
```json
{
  "deckId": 2
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Joined lobby",
  "lobby": {
    "id": "lobby_xyz789",
    "status": "waiting",
    "betAmount": 0.1,
    "betType": "fixed",
    "players": [
      {
        "id": 1,
        "wallet": "0xOWNER_ADDRESS",
        "status": "not_ready",
        "isOwner": true,
        "betStatus": "pending"
      },
      {
        "id": 2,
        "wallet": "0xYOUR_ADDRESS",
        "status": "not_ready",
        "isOwner": false,
        "betStatus": "pending"
      }
    ]
  },
  "betInfo": {
    "betAmount": 0.1,
    "betType": "fixed",
    "bettingWallet": "0xBETTING_WALLET_ADDRESS",
    "requiresBetDeposit": true
  }
}
```

---

### POST /api/battle/lobby/:lobbyId/confirm-bet

Confirm bet deposit after sending ETH to betting wallet.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `lobbyId` (path) - Lobby ID

**Request Body:**
```json
{
  "txHash": "0xBET_DEPOSIT_TX_HASH"
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Bet confirmed",
  "lobby": {
    "id": "lobby_xyz789",
    "prizePool": 0.2,
    "players": [
      {
        "id": 1,
        "betStatus": "confirmed",
        "betTxHash": "0xBET_TX_1"
      },
      {
        "id": 2,
        "betStatus": "confirmed",
        "betTxHash": "0xBET_DEPOSIT_TX_HASH"
      }
    ]
  }
}
```

---

### POST /api/battle/lobby/:lobbyId/leave

Leave a lobby.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `lobbyId` (path) - Lobby ID

**Response (200):**
```json
{
  "success": true,
  "message": "Left lobby successfully"
}
```

---

### POST /api/battle/lobby/:lobbyId/ready

Toggle ready status in lobby. For paid lobbies, bet must be confirmed first.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `lobbyId` (path) - Lobby ID

**Request Body:**
```json
{
  "ready": true
}
```

**Response (200):**
```json
{
  "success": true,
  "lobby": {
    "id": "lobby_xyz789",
    "status": "ready",
    "players": [
      {
        "id": 1,
        "status": "ready",
        "isOwner": true,
        "betStatus": "confirmed"
      },
      {
        "id": 2,
        "status": "ready",
        "isOwner": false,
        "betStatus": "confirmed"
      }
    ]
  }
}
```

**Error (400) - Bet Not Confirmed:**
```json
{
  "error": "Must confirm bet deposit before marking ready"
}
```

---

### POST /api/battle/lobby/:lobbyId/start

Start the battle (owner only, all players must be ready).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `lobbyId` (path) - Lobby ID

**Response (200):**
```json
{
  "success": true,
  "battle": {
    "id": "battle_def456",
    "lobbyId": "lobby_xyz789",
    "status": "in_progress",
    "currentTurn": 1,
    "currentPlayer": 1,
    "player1": {
      "id": 1,
      "username": "WarriorX",
      "health": 100,
      "deck": [
        {
          "cardId": 5,
          "name": "Fire Dragon",
          "attack": 85,
          "defense": 60,
          "health": 100,
          "position": null
        }
      ]
    },
    "player2": {
      "id": 2,
      "username": "Player123",
      "health": 100,
      "deck": []
    },
    "battlefield": {
      "player1": [null, null, null],
      "player2": [null, null, null]
    }
  }
}
```

---

### GET /api/battle/:battleId/state

Get current battle state.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `battleId` (path) - Battle ID

**Response (200):**
```json
{
  "battle": {
    "id": "battle_def456",
    "status": "in_progress",
    "currentTurn": 3,
    "currentPlayer": 2,
    "player1": {
      "id": 1,
      "username": "WarriorX",
      "health": 75
    },
    "player2": {
      "id": 2,
      "username": "Player123",
      "health": 85
    },
    "battlefield": {
      "player1": [
        {
          "cardId": 5,
          "name": "Fire Dragon",
          "currentHealth": 60,
          "attack": 85,
          "defense": 60,
          "isDefending": false
        },
        null,
        null
      ],
      "player2": [
        {
          "cardId": 12,
          "name": "Ice Mage",
          "currentHealth": 40,
          "attack": 70,
          "defense": 50,
          "isDefending": true
        },
        null,
        null
      ]
    },
    "lastAction": {
      "type": "attack",
      "attacker": "Fire Dragon",
      "target": "Ice Mage",
      "damage": 25
    }
  }
}
```

---

### POST /api/battle/:battleId/action

Submit a battle action.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `battleId` (path) - Battle ID

**Request Body (Place Card):**
```json
{
  "action": "place",
  "cardIndex": 0,
  "position": 1
}
```

**Request Body (Attack):**
```json
{
  "action": "attack",
  "cardPosition": 0,
  "targetPosition": 0
}
```

**Request Body (Defend):**
```json
{
  "action": "defend",
  "cardPosition": 0
}
```

**Response (200):**
```json
{
  "success": true,
  "result": {
    "action": "attack",
    "attacker": {
      "cardId": 5,
      "name": "Fire Dragon",
      "position": 0
    },
    "target": {
      "cardId": 12,
      "name": "Ice Mage",
      "position": 0
    },
    "damage": 25,
    "targetDestroyed": false,
    "targetRemainingHealth": 15
  },
  "battleState": {
    "currentTurn": 4,
    "currentPlayer": 1
  }
}
```

---

### POST /api/battle/:battleId/end-turn

End your turn.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `battleId` (path) - Battle ID

**Response (200):**
```json
{
  "success": true,
  "battleState": {
    "currentTurn": 4,
    "currentPlayer": 1
  }
}
```

---

### POST /api/battle/:battleId/surrender

Surrender the battle.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `battleId` (path) - Battle ID

**Response (200):**
```json
{
  "success": true,
  "result": {
    "winner": 2,
    "winnerUsername": "Player123",
    "reason": "surrender"
  }
}
```

---

### GET /api/battle/history

Get user's battle history.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Query Parameters:**
- `limit` (optional) - Number of results (default: 20)
- `offset` (optional) - Pagination offset (default: 0)

**Response (200):**
```json
{
  "battles": [
    {
      "id": "battle_def456",
      "opponent_id": 2,
      "opponent_username": "Player123",
      "result": "win",
      "turns": 12,
      "ended_at": "2024-01-15T11:00:00.000Z"
    }
  ],
  "stats": {
    "totalBattles": 25,
    "wins": 15,
    "losses": 10,
    "winRate": "60%"
  }
}
```

---

## Deck

### GET /api/deck/my-decks

Get all user's decks.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Response (200):**
```json
{
  "decks": [
    {
      "id": 1,
      "name": "Fire Squad",
      "is_active": true,
      "cards": [
        {
          "slot": 0,
          "nft_id": 5,
          "card": {
            "id": 5,
            "name": "Fire Dragon",
            "rarity": "rare",
            "attack": 85,
            "defense": 60,
            "health": 100,
            "image_url": "ipfs://QmXxx.../5.png"
          }
        },
        {
          "slot": 1,
          "nft_id": 12,
          "card": {
            "id": 12,
            "name": "Flame Imp",
            "rarity": "common",
            "attack": 50,
            "defense": 30,
            "health": 60,
            "image_url": "ipfs://QmXxx.../12.png"
          }
        },
        {
          "slot": 2,
          "nft_id": 8,
          "card": {
            "id": 8,
            "name": "Magma Golem",
            "rarity": "uncommon",
            "attack": 65,
            "defense": 70,
            "health": 90,
            "image_url": "ipfs://QmXxx.../8.png"
          }
        }
      ],
      "created_at": "2024-01-15T10:00:00.000Z"
    }
  ],
  "total": 3
}
```

---

### GET /api/deck/:deckId

Get a specific deck.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `deckId` (path) - Deck ID

**Response (200):**
```json
{
  "deck": {
    "id": 1,
    "name": "Fire Squad",
    "is_active": true,
    "cards": [
      {
        "slot": 0,
        "nft_id": 5,
        "card": {
          "id": 5,
          "name": "Fire Dragon",
          "rarity": "rare",
          "attack": 85,
          "defense": 60,
          "health": 100,
          "image_url": "ipfs://QmXxx.../5.png"
        }
      }
    ],
    "created_at": "2024-01-15T10:00:00.000Z"
  }
}
```

---

### POST /api/deck/create

Create a new deck.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "name": "Ice Team",
  "cards": [
    { "slot": 0, "nftId": 10 },
    { "slot": 1, "nftId": 15 },
    { "slot": 2, "nftId": 20 }
  ]
}
```

**Response (200):**
```json
{
  "success": true,
  "deck": {
    "id": 4,
    "name": "Ice Team",
    "is_active": false,
    "cards": [
      { "slot": 0, "nft_id": 10 },
      { "slot": 1, "nft_id": 15 },
      { "slot": 2, "nft_id": 20 }
    ],
    "created_at": "2024-01-15T12:00:00.000Z"
  }
}
```

**Response (400) - Invalid Deck:**
```json
{
  "error": "Deck must contain exactly 3 cards"
}
```

---

### PUT /api/deck/:deckId

Update a deck.

**Headers:**
```
Authorization: Bearer <privy_access_token>
Content-Type: application/json
```

**Parameters:**
- `deckId` (path) - Deck ID

**Request Body:**
```json
{
  "name": "Ice Team v2",
  "cards": [
    { "slot": 0, "nftId": 10 },
    { "slot": 1, "nftId": 25 },
    { "slot": 2, "nftId": 20 }
  ]
}
```

**Response (200):**
```json
{
  "success": true,
  "deck": {
    "id": 4,
    "name": "Ice Team v2",
    "cards": [
      { "slot": 0, "nft_id": 10 },
      { "slot": 1, "nft_id": 25 },
      { "slot": 2, "nft_id": 20 }
    ],
    "updated_at": "2024-01-15T12:30:00.000Z"
  }
}
```

---

### DELETE /api/deck/:deckId

Delete a deck.

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `deckId` (path) - Deck ID

**Response (200):**
```json
{
  "success": true,
  "message": "Deck deleted successfully"
}
```

---

### POST /api/deck/:deckId/set-active

Set a deck as active (for matchmaking).

**Headers:**
```
Authorization: Bearer <privy_access_token>
```

**Parameters:**
- `deckId` (path) - Deck ID

**Response (200):**
```json
{
  "success": true,
  "deck": {
    "id": 4,
    "name": "Ice Team v2",
    "is_active": true
  },
  "message": "Deck set as active"
}
```

---

## WebSocket Events

Connect to the WebSocket server with authentication:

```javascript
const socket = io('ws://localhost:3001', {
  auth: {
    token: '<privy_access_token>'
  }
});
```

### Connection Events

#### Event: `connect`
Fired when connected to server.

```javascript
socket.on('connect', () => {
  console.log('Connected to Warborn server');
});
```

#### Event: `error`
Fired on any error.

```javascript
socket.on('error', (data) => {
  console.error('Error:', data.message);
});
```

---

### Lobby Events

#### Emit: `lobby:browse`
Start browsing open lobbies.

```javascript
socket.emit('lobby:browse');
```

#### Event: `lobby:list`
Receive list of open lobbies.

```javascript
socket.on('lobby:list', (lobbies) => {
  console.log('Open lobbies:', lobbies);
});
```

#### Emit: `lobby:create`
Create a new lobby with optional betting.

```javascript
// Free lobby (no bet)
socket.emit('lobby:create', { deckId: 1 });

// Fixed tier bet
socket.emit('lobby:create', { 
  deckId: 1, 
  betAmount: 0.1, 
  betType: 'fixed' 
});

// Custom bet
socket.emit('lobby:create', { 
  deckId: 1, 
  betAmount: 0.25, 
  betType: 'custom' 
});
```

#### Event: `lobby:created`
Lobby created successfully.

```javascript
socket.on('lobby:created', (lobby) => {
  console.log('Lobby created:', lobby);
  // For paid lobbies, contains bettingWallet for bet deposit
  if (lobby.betAmount > 0) {
    console.log('Send', lobby.betAmount, 'ETH to', lobby.bettingWallet);
  }
});
```

#### Emit: `lobby:join`
Join an existing lobby.

```javascript
socket.emit('lobby:join', { lobbyId: 'lobby_xyz789', deckId: 2 });
```

#### Event: `lobby:joined`
Successfully joined lobby.

```javascript
socket.on('lobby:joined', (lobby) => {
  console.log('Joined lobby:', lobby);
});
```

#### Event: `lobby:player_joined`
Another player joined the lobby.

```javascript
socket.on('lobby:player_joined', (data) => {
  console.log('Player joined:', data.player);
});
```

#### Emit: `lobby:leave`
Leave current lobby.

```javascript
socket.emit('lobby:leave');
```

#### Event: `lobby:player_left`
A player left the lobby.

```javascript
socket.on('lobby:player_left', (data) => {
  console.log('Player left:', data.playerId);
});
```

#### Emit: `lobby:ready`
Toggle ready status. For paid lobbies, bet must be confirmed first.

```javascript
socket.emit('lobby:ready', { isReady: true });
```

#### Emit: `lobby:confirm_bet`
Confirm bet deposit after sending ETH to treasury.

```javascript
socket.emit('lobby:confirm_bet', { 
  txHash: '0xBET_DEPOSIT_TX_HASH' 
});
```

#### Event: `lobby:bet_confirmed`
Bet deposit confirmed for a player.

```javascript
socket.on('lobby:bet_confirmed', (data) => {
  console.log('Bet confirmed for:', data.player);
  console.log('Transaction:', data.txHash);
  console.log('Updated lobby:', data.lobby);
});
```

#### Event: `lobby:ready_changed`
Player ready status changed.

```javascript
socket.on('lobby:player_ready', (data) => {
  console.log('Player', data.playerId, 'ready:', data.isReady);
});
```

#### Emit: `lobby:start`
Start the battle (owner only).

```javascript
socket.emit('lobby:start');
```

#### Event: `lobby:updated`
Lobby state updated (broadcasted to all lobby members).

```javascript
socket.on('lobby:updated', (lobby) => {
  console.log('Lobby updated:', lobby);
});
```

---

### Battle Events

#### Event: `battle:started`
Battle has started.

```javascript
socket.on('battle:started', (battle) => {
  console.log('Battle started:', battle);
  // Contains initial battle state with both players' decks
});
```

#### Emit: `battle:place_card`
Place a card on the battlefield.

```javascript
socket.emit('battle:place_card', {
  cardIndex: 0,  // Index in your deck
  position: 1    // Battlefield position (0, 1, or 2)
});
```

#### Emit: `battle:action`
Perform attack or defend action.

```javascript
// Attack
socket.emit('battle:action', {
  action: 'attack',
  cardPosition: 0,      // Your card's position
  targetPosition: 1     // Enemy card's position
});

// Defend
socket.emit('battle:action', {
  action: 'defend',
  cardPosition: 0
});
```

#### Event: `battle:action_result`
Result of a battle action.

```javascript
socket.on('battle:action_result', (result) => {
  console.log('Action result:', result);
  // { action: 'attack', damage: 25, targetDestroyed: false }
});
```

#### Emit: `battle:end_turn`
End your turn.

```javascript
socket.emit('battle:end_turn');
```

#### Event: `battle:turn_changed`
Turn has changed to another player.

```javascript
socket.on('battle:turn_changed', (data) => {
  console.log('Turn changed to player:', data.currentPlayer);
});
```

#### Event: `battle:state_update`
Battle state has been updated.

```javascript
socket.on('battle:state_update', (battleState) => {
  console.log('Battle state:', battleState);
});
```

#### Emit: `battle:surrender`
Surrender the battle.

```javascript
socket.emit('battle:surrender');
```

#### Event: `battle:ended`
Battle has ended (with payout info for paid battles).

```javascript
socket.on('battle:ended', (result) => {
  console.log('Battle ended:', result);
  // {
  //   winner: 1,
  //   winnerWallet: '0xWINNER_ADDRESS',
  //   surrendered: null, // or wallet address if someone surrendered
  //   disconnected: null, // or wallet address if someone forfeited
  //   payout: {
  //     prizePool: 0.2,
  //     platformFee: 0.01,
  //     winnerPayout: 0.19,
  //     payoutTxHash: '0xPAYOUT_TX_HASH', // Transaction hash of payout
  //     refund: false, // true if draw, both get refund
  //     refundTxHashes: [] // Array of refund tx hashes if draw
  //   }
  // }
});
```

#### Event: `battle:player_disconnected`
Player disconnected, grace period started.

```javascript
socket.on('battle:player_disconnected', (data) => {
  console.log('Player disconnected:', data.wallet);
  console.log('Grace period:', data.gracePeriodMs, 'ms');
  console.log('Forfeit at:', new Date(data.expiresAt));
});
```

#### Event: `battle:player_reconnected`
Disconnected player has reconnected.

```javascript
socket.on('battle:player_reconnected', (data) => {
  console.log('Player reconnected:', data.wallet);
});
```

#### Emit: `battle:reconnect`
Reconnect to an active battle after disconnect.

```javascript
socket.emit('battle:reconnect', { battleId: 'battle_xyz789' });
```

#### Event: `battle:state`
Receive current battle state after reconnecting.

```javascript
socket.on('battle:state', (battleState) => {
  console.log('Current battle state:', battleState);
});
```

---

### Chat Events

#### Emit: `chat:join`
Join a chat room.

```javascript
// Join global chat
socket.emit('chat:join', { room: 'global' });

// Join lobby chat
socket.emit('chat:join', { room: 'lobby:lobby_xyz789' });
```

#### Event: `chat:history`
Receive chat history when joining.

```javascript
socket.on('chat:history', (messages) => {
  console.log('Chat history:', messages);
});
```

#### Emit: `chat:send`
Send a chat message.

```javascript
socket.emit('chat:send', {
  room: 'global',
  message: 'Hello everyone!'
});
```

#### Event: `chat:message`
Receive a chat message.

```javascript
socket.on('chat:message', (data) => {
  console.log(`${data.username}: ${data.message}`);
  // { userId: 1, username: 'WarriorX', message: 'Hello!', timestamp: '...' }
});
```

#### Emit: `chat:leave`
Leave a chat room.

```javascript
socket.emit('chat:leave', { room: 'global' });
```

---

## Error Responses

All endpoints may return error responses in this format:

**401 Unauthorized:**
```json
{
  "error": "Authentication required"
}
```

**403 Forbidden:**
```json
{
  "error": "Access denied"
}
```

**404 Not Found:**
```json
{
  "error": "Resource not found"
}
```

**400 Bad Request:**
```json
{
  "error": "Invalid request",
  "details": "Specific error message"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Internal server error"
}
```

---

## Rate Limiting

The API implements rate limiting to prevent abuse:

- **General endpoints:** 100 requests per minute
- **Authentication endpoints:** 10 requests per minute
- **Minting endpoints:** 5 requests per minute

When rate limited, you'll receive:

**429 Too Many Requests:**
```json
{
  "error": "Too many requests",
  "retryAfter": 60
}
```

---

## Pack Prices

| Pack Type | Price (ETH) | Cards | Rarity Chances |
|-----------|-------------|-------|----------------|
| Free | 0 | 3 | 100% Common |
| Beginner | 0.05 | 3 | 99% Common, 1% Uncommon |
| Loyalist | 0.25 | 3 | 95% Common, 4.9% Uncommon, 0.1% Rare |
| Legendary | 1.00 | 3 | 95% Common, 4.8% Uncommon, 0.19999% Rare, 0.00001% Legendary |

---

## Marketplace Fees

- **Platform Fee:** 2% of sale price
- **Seller Receives:** 98% of sale price

---

## Free Mint Requirements

- Hold at least **0.1%** of total $WAR supply
- Can claim **once per week** (resets every 7 days from last claim)
- Cannot use tokens received from a wallet that already minted this week (anti-exploit)
