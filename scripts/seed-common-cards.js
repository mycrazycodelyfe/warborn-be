/**
 * Seed Common Cards to Database
 * 
 * Run: node scripts/seed-common-cards.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

// Common cards start at card_id 1
const COMMON_CARDS = [
  {
    card_id: 1,
    name: "Jenna the Witch",
    description: "A reclusive hedge witch who dwells at the edge of Grey Willow Crossing. Jenna brews remedies for villagers and curses for those who cross her. Her tattered robes hide pockets full of strange ingredients.",
    rarity: "common",
    attack_power: 32,
    defense_power: 24,
    special_ability: "Hex Brew",
    image_url: "ipfs://bafybeicligwpdllxv6ymsuf3pn2uwsxqhirzdmcsewnwer3trkc5bgnkpy",
    metadata_uri: "ipfs://bafkreibrwtss5tzwdjn3anuz4jyolnoreybhxr4ii7vua6fgbon4rhpvyy",
  },
  {
    card_id: 2,
    name: "Annie the Bard",
    description: "A cheerful traveling minstrel known for her fiery red hair and even fiercer ballads. Annie wanders from tavern to tavern, trading songs for supper and collecting stories along the road.",
    rarity: "common",
    attack_power: 28,
    defense_power: 30,
    special_ability: "Inspiring Melody",
    image_url: "ipfs://bafybeifo2ycpprpryqckkojyc3roajux5st7siw66ev7futbp3j7mwe7pa",
    metadata_uri: "ipfs://bafkreiebj6b6xohhuqoswivcum5t2zdsrswl2tgkd3vv6udcy2jucnfpli",
  },
  {
    card_id: 3,
    name: "Arthak the Lizard Lancer",
    description: "A proud warrior from the Scaled Clans who guards the ancient temple gates. Arthak earned his spear through years of service, though he secretly dreams of exploring the lands beyond the swamp.",
    rarity: "common",
    attack_power: 35,
    defense_power: 29,
    special_ability: "Piercing Thrust",
    image_url: "ipfs://bafybeibktdymyuyqmb2qclxnw6gwyuomuu2whehuas2362e4kasbbqrudm",
    metadata_uri: "ipfs://bafkreie6dwkbjh32kxkhgdfggagwopiir3x5kafzhlibtaovmf5nx2yspi",
  },
  {
    card_id: 4,
    name: "Astag the Boar",
    description: "A wild boar that roams the highland forests, feared by farmers and hunters alike. Astag has survived countless winters and bears the scars to prove it. Approach with caution.",
    rarity: "common",
    attack_power: 38,
    defense_power: 22,
    special_ability: "Wild Charge",
    image_url: "ipfs://bafybeihxkp5fumctj4f7dx56psswzetnpp4r3weh3ppvteggl7qzay3zcm",
    metadata_uri: "ipfs://bafkreigqiyiifb4d42o2ecifehop6uxzwfuro5w7uhxt4h35qwaonqugya",
  },
  {
    card_id: 5,
    name: "Bella the Fairy",
    description: "A curious fairy tinkerer who builds tiny contraptions from mushroom caps and dewdrops. Bella trades her inventions with forest creatures for shiny trinkets and interesting gossip.",
    rarity: "common",
    attack_power: 22,
    defense_power: 26,
    special_ability: "Pixie Dust",
    image_url: "ipfs://bafybeienszrgsuj33ey2bga3knzvlolpxqiqsyr6gbr6vuvcrowuntknxe",
    metadata_uri: "ipfs://bafkreigswmcm4mm56jasqcgnykx62iubssnowbuu3a6boz4ywewvjimvku",
  },
  {
    card_id: 6,
    name: "Gobo the Goblin Smuggler",
    description: "A scrappy goblin who makes a living moving goods that others would rather not be seen carrying. Gobo knows every back alley and secret tunnel in the borderlands. His prices are fair, his discretion absolute.",
    rarity: "common",
    attack_power: 30,
    defense_power: 20,
    special_ability: "Smoke Bomb",
    image_url: "ipfs://bafybeihrg7aidmlibwqe24dzwj5trjiawcblfykencsax52ngwshefm7ia",
    metadata_uri: "ipfs://bafkreiexk6rfjlhpkpqhujssvuc224okv2qaffgkgt45qu46pesdeiecqq",
  },
  {
    card_id: 7,
    name: "Leonard the Gate Guard",
    description: "A weary soldier who has manned the castle gates for twenty years. Leonard has seen wars come and go, kings rise and fall. He does his duty without complaint, dreaming of the day he can finally retire.",
    rarity: "common",
    attack_power: 26,
    defense_power: 36,
    special_ability: "Shield Wall",
    image_url: "ipfs://bafybeibrx723r33uv6qvim2lwa6d3vrzgrbuaekyu7c33h3thnffi7tj7i",
    metadata_uri: "ipfs://bafkreig2xwf67pmv2mbhxfl4svcyk5a4g4pmragiknzp4bsovbxrc7utly",
  },
  {
    card_id: 8,
    name: "Lynwen the Elven Ranger",
    description: "A young elven scout who patrols the borders of the Silverwood. Lynwen is still learning the ancient ways of his people, but his keen eyes and swift blade have already saved many travelers from danger.",
    rarity: "common",
    attack_power: 33,
    defense_power: 27,
    special_ability: "Quick Shot",
    image_url: "ipfs://bafybeid7qy7vlwvlwwkpacvxobjqbae4vivnpvqhq5e4tiaghjbzacvu2u",
    metadata_uri: "ipfs://bafkreiaekdu5f2qvcmb4mvpars2hfg7ou6tpfza4d4ghxix2k7oovyal24",
  },
  {
    card_id: 9,
    name: "Robert the Farmer",
    description: "A humble wheat farmer who tends his fields near the old windmill. Robert has no interest in adventure or glory, just honest work and a warm hearth. But even farmers must fight when war comes to their doorstep.",
    rarity: "common",
    attack_power: 20,
    defense_power: 25,
    special_ability: "Harvest Strength",
    image_url: "ipfs://bafybeihzmboiyi76so5bwdysctp6jtdsryozfraugdidvidlkh7okbowme",
    metadata_uri: "ipfs://bafkreigtqwhahfvfre4hdjj3whmy3i2jrki5gtbfcfkeztevt32cuui6sa",
  },
  {
    card_id: 10,
    name: "Simmi the Slime",
    description: "A friendly blue slime found bouncing along muddy forest paths. Simmi is not particularly smart or strong, but its cheerful wobbling has charmed many an adventurer into sparing its life.",
    rarity: "common",
    attack_power: 18,
    defense_power: 32,
    special_ability: "Absorb",
    image_url: "ipfs://bafybeibn6wwgwu5qlgvnnageu4pdc4ovlrtb4yocw2czncbcmo46ehqaai",
    metadata_uri: "ipfs://bafkreigv4u4jiv5bms3jbnfkc3h6mbqafe6up4h5wjulzngucynnlwim24",
  },
  {
    card_id: 11,
    name: "Zolkhan the Blacksmith",
    description: "A burly craftsman who runs the only forge in the mountain village. Zolkhan shapes horseshoes and plowblades by day, but late at night he secretly hammers out blades for the resistance.",
    rarity: "common",
    attack_power: 28,
    defense_power: 34,
    special_ability: "Forged Armor",
    image_url: "ipfs://bafybeigapofda65yxgd7g42mbzxkeswmbore2jwesk3wwibizazvekuqji",
    metadata_uri: "ipfs://bafkreifdssts6dinb36em55dyp7g2znc25rl3tcstiuaxlnyeetymo4xki",
  },
];

async function seedCommonCards() {
  console.log("Connecting to database...");
  
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("Connected to database.");
  console.log(`Seeding ${COMMON_CARDS.length} common cards...`);

  try {
    for (const card of COMMON_CARDS) {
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

    console.log("\nCommon cards seeding complete!");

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
seedCommonCards()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  });
