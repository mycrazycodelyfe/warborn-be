/**
 * Seed Legendary Cards to Database
 * 
 * Run: node scripts/seed-legendary-cards.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

// Legendary cards start at card_id 24
const LEGENDARY_CARDS = [
  {
    card_id: 24,
    name: "Astrid the Valkyrie",
    description: "Once a mortal shield-maiden who fell defending her village from a demonic horde, Astrid was chosen by the Sky Father himself to serve as his divine executioner. Her silver armor was forged from the tears of the heavens, and her shield bears the Crest of Eternal Dawn - said to blind any who gaze upon it with malice. For a thousand years she has descended upon battlefields to claim the souls of the worthy, guiding fallen heroes to the halls of glory. Legends speak of her single-handedly holding the Bridge of Ascension against Lucif's demon legions for seven days and seven nights. Where her blade falls, the wicked perish. Where her light shines, hope is reborn.",
    rarity: "legendary",
    attack_power: 88,
    defense_power: 92,
    special_ability: "Divine Judgment",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeigrc27kzz75mevdja4fuijxyi542rpfpdfcmonjzmhzsgvicm4bii",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreibi6avlfbavkkyylnbstdym62vaz74f52xrig3zyyqme65xd6uc64",
  },
  {
    card_id: 25,
    name: "Behemoth the Beast",
    description: "Born from the primordial chaos before the gods shaped the world, Behemoth is the living embodiment of nature's unbridled fury. His roar summons hurricanes, his footsteps trigger earthquakes, and lightning courses through his veins like blood. Ancient texts speak of the Cataclysm of the Third Age, when Behemoth awoke from his slumber beneath the Shattered Peaks and laid waste to the entire Valorian Empire in a single night. No army has ever stopped him - they can only pray he returns to sleep. The storm that surrounds him is not weather; it is his very essence, crackling with enough power to reduce mountains to dust. Some worship him as a god of destruction. Others know the truth: he is destruction itself.",
    rarity: "legendary",
    attack_power: 98,
    defense_power: 85,
    special_ability: "Primordial Cataclysm",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeignau4notmubxzrjzzgsqd7itfpponmzhr6y65rwaq2pyt57wu4iy",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicwtzxgxagb65qf5wezznptl4h6swss5chf74jeqc34d4bq4lnw7y",
  },
  {
    card_id: 26,
    name: "Lucif the Demon King",
    description: "The firstborn of the Abyssal Throne, Lucif has ruled the Nine Hells for eons uncounted. Once the most beautiful of the celestial beings, he led the Great Rebellion against the heavens and was cast down into eternal darkness - but he made that darkness his kingdom. His scythe, Soulrender, has claimed the lives of seven archangels and countless mortal champions. The mere whisper of his name causes infants to cry and holy flames to flicker. Yet Lucif is no mindless destroyer; he is a master strategist who has spent millennia weaving plots within plots. Every war, every fallen kingdom, every corrupted soul - all threads in his grand design. He does not seek to destroy the world. He seeks to own it, one damned soul at a time.",
    rarity: "legendary",
    attack_power: 95,
    defense_power: 88,
    special_ability: "Soulrender",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeifttcw73n5uhl75dihg3u6fknlq75coqpq7q5da5dsuepc446dmum",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreihgpukkqie2wcpgi75is6qygfeuzwswrdwbjqipwvwzpgdqledzau",
  },
  {
    card_id: 27,
    name: "Mothru the Moth Titan",
    description: "Guardian of the Veil Between Worlds, Mothru has existed since before mortals learned to dream. Her iridescent wings contain the patterns of every reality that ever was or will be - to gaze upon them is to glimpse infinity itself. Ancient seers called her the Weaver of Fates, for the scales that fall from her wings become the threads of destiny. She does not fight with claws or fangs, but with the terrible weight of cosmic truth. Those who face her are forced to witness every consequence of every choice they ever made. Most go mad. The worthy are transformed. Mothru serves neither good nor evil; she serves Balance. When the scales tip too far in any direction, she appears to correct them - whether mortals wish it or not.",
    rarity: "legendary",
    attack_power: 82,
    defense_power: 96,
    special_ability: "Cosmic Truth",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeibkqvq5klezchahm7kv5lepch3kqhi3iwtcfqhc64vgh3xzgwlrly",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicoule7jnp4f6b4noqwhsfcogjhymyybqreetlvpyrvdvysjpma6a",
  },
  {
    card_id: 28,
    name: "Oniryu the Hell Samurai",
    description: "In life, Oniryu was the greatest swordsman the Eastern Kingdoms had ever known - a warrior so devoted to his craft that he made a pact with the Dragon of the Crimson Moon to transcend mortal limits. The price was his humanity. Now neither living nor dead, he walks between the realm of mortals and the depths of Jigoku, the Hell of Endless War. His blade, Higanbana, is said to cut not flesh but fate itself - those struck by it do not merely die, they are erased from the tapestry of existence. The crimson robes he wears are stained with the blood of ten thousand souls, each one a master warrior who dared to challenge him. Behind him always lurks the shadow of his patron - the Hell Dragon - waiting to claim the souls his servant harvests.",
    rarity: "legendary",
    attack_power: 96,
    defense_power: 78,
    special_ability: "Fate Severing",
    image_url: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafybeifqo6a64a3olrlakyocsqtsuwx4y35kshi47tv33w2jydrinvzsu4",
    metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidc57luzvylzrpaqx7ulh63dasqt2zmoqrxai7ofqjkawkvnqv6sm",
  },
];

async function seedLegendaryCards() {
  console.log("Connecting to database...");
  
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("Connected to database.");
  console.log(`Seeding ${LEGENDARY_CARDS.length} legendary cards...`);

  try {
    for (const card of LEGENDARY_CARDS) {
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

    console.log("\nLegendary cards seeding complete!");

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
seedLegendaryCards()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  });
