/**
 * Seed Uncommon Cards to Database
 * 
 * Run: node scripts/seed-uncommon-cards.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

// Uncommon cards start at card_id 12
const UNCOMMON_CARDS = [
  {
    card_id: 12,
    name: "Baal the Fire Spirit",
    description: "Born from the heart of a dying volcano, Baal is a restless spirit of pure flame. He wanders the scorched wastelands seeking purpose, leaving trails of molten rock in his wake. Some say he was once a mortal mage who sought immortality through forbidden fire magic.",
    rarity: "uncommon",
    attack_power: 52,
    defense_power: 38,
    special_ability: "Inferno Burst",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeifhcj45vdqdk22ukakdnstezymtnfjf4btcmh3bgdcrsprti6zmje",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreigz5mujoc26tth5di7g654h6updzohzjs6uofeh3jbj433kajqns4",
  },
  {
    card_id: 13,
    name: "Lysven from Mist Wood",
    description: "A sentinel of the ancient Mist Wood, Lysven has guarded its borders for over two centuries. Her platinum hair marks her as one of the old bloodlines, and her arrows fly true even through the thickest fog. She speaks rarely, but the forest whispers her name with reverence.",
    rarity: "uncommon",
    attack_power: 48,
    defense_power: 42,
    special_ability: "Mist Arrow",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeiayruofpew6sjtjcjg26pdx7sd5bc7jrr6svs5ne2avpx3zjijn74",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreifg6usemuegpgc5bsn2r4ewrnj5qo4rxj3ul4xrbafkztagu5lsia",
  },
  {
    card_id: 14,
    name: "Takeshi the Ronin",
    description: "Once a samurai of the Eastern Clans, Takeshi now walks the path of the masterless. His banner reads 'Life and death are like the wind' - a reminder of the lord he failed to protect. He sells his blade to worthy causes, seeking redemption one duel at a time.",
    rarity: "uncommon",
    attack_power: 50,
    defense_power: 40,
    special_ability: "Wind Slash",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeietmmac2lntqrpbxrqz3towxzm5gzya6iswcglztjx7f35i5d25qu",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreifnleummmtuldd2v7poser6ok3om4u5stvue3dcicfm3ch7pf5fcy",
  },
  {
    card_id: 15,
    name: "Thorur the Treant",
    description: "Thorur has stood in the Eldergrove for a thousand years, watching civilizations rise and fall like seasons. When the forest is threatened, he awakens from his slumber to crush those who would harm the ancient woods. Moss grows on his bark, and birds nest in his branches.",
    rarity: "uncommon",
    attack_power: 44,
    defense_power: 54,
    special_ability: "Ancient Roots",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeide7d522lu64fujztnhoxckyqlht7x3noaxdmkaaepakpa3jejdzy",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiauqj6stkvrcjbq25xntitv2masfgyybpjh4ndqfrf2slrsfmjxke",
  },
  {
    card_id: 16,
    name: "Valar the Assassin",
    description: "A shadow among shadows, Valar serves the Obsidian Guild from the dark spires of Ravenholdt. No one knows his true face, and those who glimpse it rarely live to speak of it. His twin daggers have ended the lives of nobles and tyrants alike - for the right price.",
    rarity: "uncommon",
    attack_power: 55,
    defense_power: 35,
    special_ability: "Shadow Strike",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeidl4sda2s227xc5upohwjcebfs5qf7z7gecuualfno6eymel4xfei",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreic4lbtz37vljla3stnnkmftuh2gvim54xijf4g75be4swmmjghrjq",
  },
];

async function seedUncommonCards() {
  console.log("Connecting to database...");
  
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("Connected to database.");
  console.log(`Seeding ${UNCOMMON_CARDS.length} uncommon cards...`);

  try {
    for (const card of UNCOMMON_CARDS) {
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

    console.log("\nUncommon cards seeding complete!");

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
seedUncommonCards()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  });
