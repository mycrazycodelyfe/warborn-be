/**
 * Seed Rare Cards to Database
 * 
 * Run: node scripts/seed-rare-cards.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

// Rare cards start at card_id 17
const RARE_CARDS = [
  {
    card_id: 17,
    name: "Aster the Ice Mage",
    description: "Once the brightest student of the Frostspire Academy, Aster now wanders the frozen wastes alone. She sought forbidden knowledge to save her dying sister, but the spell backfired, turning her heart to ice. Now she commands winter itself, her emotions frozen away with the memories of who she used to be.",
    rarity: "rare",
    attack_power: 68,
    defense_power: 52,
    special_ability: "Frozen Heart",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeidbcfzpij5v36jlowneatuvd2vuhx5ugebqja5myy6wqy4dr7bqzm",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidnjigdztceu3er5fq3y6rk6dno3rdbqnxmpx7ebefd3e4eaqhise",
  },
  {
    card_id: 18,
    name: "Ether the Unicorn",
    description: "The last of the Celestial Steeds, Ether has walked the mortal realm for three thousand years. Her horn carries the light of a dying star, and her hooves leave flowers blooming in frozen soil. She appears only to those pure of heart, offering guidance through the darkest of times.",
    rarity: "rare",
    attack_power: 58,
    defense_power: 70,
    special_ability: "Starlight Blessing",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeihjqyfarqbrbppzaxl7csiipgvhuqg3dgfs4wuxndlj55s3jmdwsi",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiead2ts6urd4tkjphmpy63qffqg7gxkuugiwlkzrcgfxpl47dkequ",
  },
  {
    card_id: 19,
    name: "Galadryn the Elven Archer",
    description: "Captain of the Verdant Guard and protector of the Eternal Glade, Galadryn has defended elven lands for five centuries. Her golden bow was crafted from a branch of the World Tree itself, and it is said her arrows can pierce through any darkness. She has never missed a shot.",
    rarity: "rare",
    attack_power: 72,
    defense_power: 48,
    special_ability: "World Tree Arrow",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeichna3omkfwhg65oh5t6jjbk62tchhctvnkg3whwfed2ouvajgbqe",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreihoioadtpl7nwbxepi3u3myvmqc67uwfh2ouzh43e2ddusizfowqu",
  },
  {
    card_id: 20,
    name: "Gladius the Flame Warrior",
    description: "Forged in the heart of Mount Pyrrhus, Gladius is not merely a warrior who wields fire - he has become one with it. His crimson armor is fused to his flesh, and his blade burns with the fury of a thousand suns. He seeks the dragon that destroyed his homeland, leaving only ashes in his wake.",
    rarity: "rare",
    attack_power: 75,
    defense_power: 55,
    special_ability: "Infernal Blade",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeihavak2fo3boc4hnaaleu6k624jmljwolncp3ezwrw4bj662of4de",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreigbrehomq2id7sya6kn4lurxzcmcojbv7nh4ko6zl4rr4o67ra3zu",
  },
  {
    card_id: 21,
    name: "Korthu the Barbarian",
    description: "Chieftain of the Bloodfang tribe and undefeated champion of the arena pits. Korthu wears the skulls of every warlord he has slain, and his war cry alone has been known to break enemy formations. He fights not for gold or glory, but for the thrill of battle itself.",
    rarity: "rare",
    attack_power: 78,
    defense_power: 50,
    special_ability: "Bloodfang Rage",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeibitzb3kw6vk2avizcfbaxyjerqouc5hyva6o3vm6jod265pzy6v4",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreic66boc7sdbxvusx32gm5khlqub7eto6swtcspvgfgtltpwtipmby",
  },
  {
    card_id: 22,
    name: "Mogul Twin Axe",
    description: "The most feared war boss of the Ironskull Horde, Mogul earned his name by cleaving through an entire battalion with his twin axes in a single night. The skulls on his shoulders belong to generals who underestimated him. His horde follows him not out of loyalty, but out of terror.",
    rarity: "rare",
    attack_power: 76,
    defense_power: 58,
    special_ability: "Cleaving Strike",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeibiirbsddejymfcrvix533q6vw2stffbpcjcf6u5ivubf2frklnea",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicthv5opg47ak4uqql75vlsjtf2pm3ppadkmzlccdeueurdcmjlfa",
  },
  {
    card_id: 23,
    name: "Tord the Rock",
    description: "An ancient earth elemental awakened from a thousand-year slumber when miners disturbed his mountain home. Tord remembers when the world was young and the first mountains rose from the sea. His body is held together by primordial magic, and each step he takes shakes the ground for miles.",
    rarity: "rare",
    attack_power: 62,
    defense_power: 82,
    special_ability: "Earthen Fortress",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeieo2miqpu32boavy47glhgnubp5nqidbawqwwyvqbm4y4v6un2pji",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiae2u3kbtzedpze2qo7ljtt2a4wms34vws3bikbow5wylxuit3hii",
  },
];

async function seedRareCards() {
  console.log("Connecting to database...");
  
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("Connected to database.");
  console.log(`Seeding ${RARE_CARDS.length} rare cards...`);

  try {
    for (const card of RARE_CARDS) {
      // Check if card already exists
      const [existing] = await connection.execute(
        "SELECT id FROM cards WHERE card_id = ? OR name = ?",
        [card.card_id, card.name]
      );

      if (existing.length > 0) {
        console.log(`Card "${card.name}" (card_id: ${card.card_id}) already exists, skipping...`);
        continue;
      }

      // Insert card matching actual schema
      await connection.execute(
        `INSERT INTO cards (
          card_id, name, description, rarity, 
          attack_power, defense_power, special_ability,
          image_url, metadata_uri, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          card.card_id,
          card.name,
          card.description,
          card.rarity,
          card.attack_power,
          card.defense_power,
          card.special_ability,
          card.image_url,
          card.metadata_uri,
          true, // is_active
        ]
      );

      console.log(`[${card.card_id}] Inserted: ${card.name}`);
    }

    console.log("\nRare cards seeding complete!");

    // Show summary
    const [summary] = await connection.execute(
      "SELECT rarity, COUNT(*) as count FROM cards GROUP BY rarity"
    );
    console.log("\nCard summary by rarity:");
    summary.forEach((row) => {
      console.log(`  ${row.rarity}: ${row.count}`);
    });

  } catch (error) {
    console.error("Error seeding cards:", error);
    throw error;
  } finally {
    await connection.end();
    console.log("\nDatabase connection closed.");
  }
}

// Run the script
seedRareCards()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  });
