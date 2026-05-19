-- ===========================================
-- WARBORN DATABASE SCHEMA
-- MySQL Database Scripts
-- ===========================================

-- Create database
CREATE DATABASE IF NOT EXISTS warborn CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE warborn;

-- ===========================================
-- USERS TABLE
-- ===========================================
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    wallet_address VARCHAR(42) NOT NULL UNIQUE,
    privy_user_id VARCHAR(255) NULL,
    username VARCHAR(50) NULL,
    avatar_url VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP NULL,
    is_banned BOOLEAN DEFAULT FALSE,
    ban_reason VARCHAR(500) NULL,
    INDEX idx_wallet_address (wallet_address),
    INDEX idx_privy_user_id (privy_user_id)
) ENGINE=InnoDB;

-- ===========================================
-- FREE MINT TRACKING TABLE
-- Tracks weekly free mints and anti-exploit measures
-- ===========================================
CREATE TABLE free_mint_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    wallet_address VARCHAR(42) NOT NULL,
    minted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    week_number INT NOT NULL COMMENT 'ISO week number of the year',
    year INT NOT NULL,
    pack_id INT NULL COMMENT 'Reference to the pack opened',
    transaction_hash VARCHAR(66) NULL,
    INDEX idx_wallet_week (wallet_address, week_number, year),
    INDEX idx_user_week (user_id, week_number, year),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- WAR TOKEN TRANSFER TRACKING
-- For anti-exploit: tracks $WAR transfers between wallets
-- ===========================================
CREATE TABLE war_token_transfers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    from_address VARCHAR(42) NOT NULL,
    to_address VARCHAR(42) NOT NULL,
    amount DECIMAL(36, 18) NOT NULL,
    transaction_hash VARCHAR(66) NOT NULL UNIQUE,
    block_number BIGINT NOT NULL,
    transferred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_from_address (from_address),
    INDEX idx_to_address (to_address),
    INDEX idx_block_number (block_number)
) ENGINE=InnoDB;

-- ===========================================
-- LINKED WALLETS FOR ANTI-EXPLOIT
-- Tracks wallet relationships for free mint eligibility
-- ===========================================
CREATE TABLE linked_wallets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    source_wallet VARCHAR(42) NOT NULL,
    linked_wallet VARCHAR(42) NOT NULL,
    link_type ENUM('transfer_in', 'transfer_out') NOT NULL,
    first_transfer_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_transfer_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total_transfers INT DEFAULT 1,
    INDEX idx_source_wallet (source_wallet),
    INDEX idx_linked_wallet (linked_wallet),
    UNIQUE KEY unique_link (source_wallet, linked_wallet, link_type)
) ENGINE=InnoDB;

-- ===========================================
-- CARDS TABLE
-- Master list of all card types in the game
-- ===========================================
CREATE TABLE cards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    card_id INT NOT NULL UNIQUE COMMENT 'On-chain card ID',
    name VARCHAR(100) NOT NULL,
    description TEXT NULL,
    rarity ENUM('common', 'uncommon', 'rare', 'legendary') NOT NULL,
    attack_power INT NOT NULL DEFAULT 0,
    defense_power INT NOT NULL DEFAULT 0,
    special_ability VARCHAR(255) NULL,
    image_url VARCHAR(500) NULL,
    metadata_uri VARCHAR(500) NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_card_id (card_id),
    INDEX idx_rarity (rarity)
) ENGINE=InnoDB;

-- ===========================================
-- PACKS TABLE
-- Pack definitions and types
-- ===========================================
CREATE TABLE pack_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT NULL,
    price_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    cards_per_pack INT NOT NULL DEFAULT 3,
    common_chance DECIMAL(10, 8) NOT NULL DEFAULT 1.00000000,
    uncommon_chance DECIMAL(10, 8) NOT NULL DEFAULT 0.00000000,
    rare_chance DECIMAL(10, 8) NOT NULL DEFAULT 0.00000000,
    legendary_chance DECIMAL(10, 8) NOT NULL DEFAULT 0.00000000,
    is_free BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Insert default pack types
-- Rarity order: common, uncommon, rare, legendary
INSERT INTO pack_types (name, description, price_eth, cards_per_pack, common_chance, uncommon_chance, rare_chance, legendary_chance, is_free) VALUES
('free', 'Weekly free pack for $WAR holders', 0, 3, 1.00000000, 0.00000000, 0.00000000, 0.00000000, TRUE),
('beginner', 'Beginner Pack - Great for starters (99% common, 1% uncommon)', 0.05, 3, 0.99000000, 0.01000000, 0.00000000, 0.00000000, FALSE),
('loyalist', 'Loyalist Pack - Better odds (95% common, 4.9% uncommon, 0.1% rare)', 0.25, 3, 0.95000000, 0.04900000, 0.00100000, 0.00000000, FALSE),
('legendary', 'Legendary Pack - Chase the rarest (95% common, 4.8% uncommon, 0.19999% rare, 0.00001% legendary)', 1.00, 3, 0.95000000, 0.04800000, 0.00199990, 0.00000010, FALSE);

-- ===========================================
-- USER PACKS TABLE
-- Packs owned by users (purchased or free)
-- ===========================================
CREATE TABLE user_packs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    pack_type_id INT NOT NULL,
    purchase_transaction_hash VARCHAR(66) NULL,
    purchase_price_eth DECIMAL(18, 8) NULL,
    is_opened BOOLEAN DEFAULT FALSE,
    purchased_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    opened_at TIMESTAMP NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_is_opened (is_opened),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (pack_type_id) REFERENCES pack_types(id)
) ENGINE=InnoDB;

-- ===========================================
-- PACK CARDS TABLE
-- Cards revealed from opened packs (before minting)
-- ===========================================
CREATE TABLE pack_cards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_pack_id INT NOT NULL,
    card_id INT NOT NULL COMMENT 'Reference to cards.card_id',
    rarity ENUM('common', 'uncommon', 'rare', 'legendary') NOT NULL,
    is_minted BOOLEAN DEFAULT FALSE,
    mint_transaction_hash VARCHAR(66) NULL,
    minted_at TIMESTAMP NULL,
    revealed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_pack_id (user_pack_id),
    INDEX idx_is_minted (is_minted),
    FOREIGN KEY (user_pack_id) REFERENCES user_packs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- USER NFT INVENTORY
-- Tracks NFTs owned by users (synced from blockchain)
-- ===========================================
CREATE TABLE user_nfts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    card_id INT NOT NULL COMMENT 'On-chain card ID / token ID',
    quantity INT NOT NULL DEFAULT 1,
    acquired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_card_id (card_id),
    UNIQUE KEY unique_user_card (user_id, card_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- MARKETPLACE LISTINGS
-- NFTs listed for sale
-- ===========================================
CREATE TABLE marketplace_listings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL,
    card_id INT NOT NULL COMMENT 'On-chain card ID',
    quantity INT NOT NULL DEFAULT 1,
    price_eth DECIMAL(18, 8) NOT NULL,
    status ENUM('active', 'sold', 'cancelled') DEFAULT 'active',
    transfer_to_treasury_tx VARCHAR(66) NULL COMMENT 'TX hash of NFT transfer to treasury',
    listed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    sold_at TIMESTAMP NULL,
    cancelled_at TIMESTAMP NULL,
    INDEX idx_seller_id (seller_id),
    INDEX idx_card_id (card_id),
    INDEX idx_status (status),
    INDEX idx_price (price_eth),
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- MARKETPLACE SALES
-- Completed sales records
-- ===========================================
CREATE TABLE marketplace_sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    listing_id INT NOT NULL,
    seller_id INT NOT NULL,
    buyer_id INT NOT NULL,
    card_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    sale_price_eth DECIMAL(18, 8) NOT NULL,
    platform_fee_eth DECIMAL(18, 8) NOT NULL,
    seller_received_eth DECIMAL(18, 8) NOT NULL,
    buyer_payment_tx VARCHAR(66) NULL COMMENT 'TX hash of buyer payment',
    seller_payout_tx VARCHAR(66) NULL COMMENT 'TX hash of seller payout',
    nft_transfer_tx VARCHAR(66) NULL COMMENT 'TX hash of NFT to buyer',
    completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_listing_id (listing_id),
    INDEX idx_seller_id (seller_id),
    INDEX idx_buyer_id (buyer_id),
    FOREIGN KEY (listing_id) REFERENCES marketplace_listings(id),
    FOREIGN KEY (seller_id) REFERENCES users(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ===========================================
-- USER DECKS
-- Battle deck configurations
-- ===========================================
CREATE TABLE user_decks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(50) NOT NULL DEFAULT 'Main Deck',
    card_1_id INT NOT NULL COMMENT 'On-chain card ID',
    card_2_id INT NOT NULL COMMENT 'On-chain card ID',
    card_3_id INT NOT NULL COMMENT 'On-chain card ID',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- BATTLE LOBBIES (for bet tracking)
-- ===========================================
CREATE TABLE battle_lobbies (
    id VARCHAR(36) PRIMARY KEY COMMENT 'UUID',
    owner_id INT NOT NULL,
    bet_amount_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    bet_type ENUM('free', 'fixed', 'custom') NOT NULL DEFAULT 'free',
    status ENUM('waiting', 'ready', 'in_battle', 'finished', 'cancelled') DEFAULT 'waiting',
    player_1_id INT NULL,
    player_2_id INT NULL,
    player_1_bet_tx VARCHAR(66) NULL COMMENT 'TX hash of player 1 bet deposit',
    player_2_bet_tx VARCHAR(66) NULL COMMENT 'TX hash of player 2 bet deposit',
    player_1_bet_confirmed BOOLEAN DEFAULT FALSE,
    player_2_bet_confirmed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP NULL,
    ended_at TIMESTAMP NULL,
    INDEX idx_owner (owner_id),
    INDEX idx_status (status),
    INDEX idx_bet_amount (bet_amount_eth),
    FOREIGN KEY (owner_id) REFERENCES users(id),
    FOREIGN KEY (player_1_id) REFERENCES users(id),
    FOREIGN KEY (player_2_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ===========================================
-- BATTLE HISTORY
-- Records of completed battles
-- ===========================================
CREATE TABLE battles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lobby_id VARCHAR(36) NOT NULL COMMENT 'Redis lobby UUID',
    player_1_id INT NOT NULL,
    player_2_id INT NOT NULL,
    winner_id INT NULL,
    player_1_deck_id INT NULL,
    player_2_deck_id INT NULL,
    total_rounds INT NOT NULL DEFAULT 0,
    bet_amount_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    prize_pool_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    platform_fee_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    winner_payout_eth DECIMAL(18, 8) NOT NULL DEFAULT 0,
    payout_tx VARCHAR(66) NULL COMMENT 'TX hash of winner payout',
    battle_data JSON NULL COMMENT 'Full battle replay data',
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP NULL,
    status ENUM('in_progress', 'completed', 'abandoned', 'refunded') DEFAULT 'in_progress',
    INDEX idx_player_1 (player_1_id),
    INDEX idx_player_2 (player_2_id),
    INDEX idx_winner (winner_id),
    INDEX idx_lobby (lobby_id),
    INDEX idx_bet_amount (bet_amount_eth),
    FOREIGN KEY (player_1_id) REFERENCES users(id),
    FOREIGN KEY (player_2_id) REFERENCES users(id),
    FOREIGN KEY (winner_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ===========================================
-- BATTLE BET TRANSACTIONS
-- Tracks all bet-related transactions
-- ===========================================
CREATE TABLE battle_bet_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lobby_id VARCHAR(36) NOT NULL,
    user_id INT NOT NULL,
    transaction_type ENUM('deposit', 'payout', 'refund', 'platform_fee') NOT NULL,
    amount_eth DECIMAL(18, 8) NOT NULL,
    transaction_hash VARCHAR(66) NULL,
    status ENUM('pending', 'confirmed', 'failed') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP NULL,
    INDEX idx_lobby (lobby_id),
    INDEX idx_user (user_id),
    INDEX idx_type (transaction_type),
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ===========================================
-- PLAYER DISCONNECTION TRACKING
-- For grace period handling
-- ===========================================
CREATE TABLE battle_disconnections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    lobby_id VARCHAR(36) NOT NULL,
    user_id INT NOT NULL,
    disconnected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reconnected_at TIMESTAMP NULL,
    grace_period_expires_at TIMESTAMP NOT NULL,
    forfeited BOOLEAN DEFAULT FALSE,
    INDEX idx_lobby (lobby_id),
    INDEX idx_user (user_id),
    INDEX idx_expires (grace_period_expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- ===========================================
-- BATTLE ROUNDS
-- Individual round data for battles
-- ===========================================
CREATE TABLE battle_rounds (
    id INT AUTO_INCREMENT PRIMARY KEY,
    battle_id INT NOT NULL,
    round_number INT NOT NULL,
    player_1_card_id INT NOT NULL,
    player_2_card_id INT NOT NULL,
    player_1_action ENUM('attack', 'defend') NOT NULL,
    player_2_action ENUM('attack', 'defend') NOT NULL,
    player_1_damage_dealt INT DEFAULT 0,
    player_2_damage_dealt INT DEFAULT 0,
    round_winner_id INT NULL,
    round_data JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_battle_id (battle_id),
    FOREIGN KEY (battle_id) REFERENCES battles(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- PLAYER STATS
-- Aggregated player statistics
-- ===========================================
CREATE TABLE player_stats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    total_battles INT DEFAULT 0,
    total_wins INT DEFAULT 0,
    total_losses INT DEFAULT 0,
    win_streak INT DEFAULT 0,
    best_win_streak INT DEFAULT 0,
    total_damage_dealt BIGINT DEFAULT 0,
    total_damage_received BIGINT DEFAULT 0,
    rating INT DEFAULT 1000 COMMENT 'ELO-like rating',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- CHAT MESSAGES
-- Lobby and global chat history
-- ===========================================
CREATE TABLE chat_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    lobby_id VARCHAR(36) NULL COMMENT 'NULL for global chat',
    message TEXT NOT NULL,
    message_type ENUM('text', 'system', 'emote') DEFAULT 'text',
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_lobby_id (lobby_id),
    INDEX idx_created_at (created_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===========================================
-- TRANSACTIONS LOG
-- All blockchain transactions initiated by backend
-- ===========================================
CREATE TABLE transactions_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    transaction_type ENUM('mint', 'transfer', 'marketplace_buy', 'marketplace_sell', 'pack_purchase', 'payout') NOT NULL,
    transaction_hash VARCHAR(66) NULL,
    from_address VARCHAR(42) NOT NULL,
    to_address VARCHAR(42) NOT NULL,
    value_eth DECIMAL(18, 8) NULL,
    gas_used BIGINT NULL,
    status ENUM('pending', 'confirmed', 'failed') DEFAULT 'pending',
    error_message TEXT NULL,
    metadata JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_transaction_hash (transaction_hash),
    INDEX idx_status (status),
    INDEX idx_type (transaction_type),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ===========================================
-- SYSTEM CONFIGURATION
-- Runtime configuration values
-- ===========================================
CREATE TABLE system_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    config_key VARCHAR(100) NOT NULL UNIQUE,
    config_value TEXT NOT NULL,
    description VARCHAR(255) NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Insert default system configuration
INSERT INTO system_config (config_key, config_value, description) VALUES
('maintenance_mode', 'false', 'Enable/disable maintenance mode'),
('free_mint_enabled', 'true', 'Enable/disable free minting'),
('marketplace_enabled', 'true', 'Enable/disable marketplace'),
('battle_enabled', 'true', 'Enable/disable battle system'),
('betting_enabled', 'true', 'Enable/disable betting system'),
('battle_platform_fee_percentage', '5', 'Platform fee percentage for battle bets'),
('battle_grace_period_minutes', '3', 'Grace period in minutes for disconnected players'),
('last_war_sync_block', '0', 'Last synced block for $WAR transfers');
