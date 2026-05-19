/**
 * Update Cards Metadata URI in Database
 * 
 * Run this script to update existing cards with new Pinata gateway metadata URIs
 * Run: node scripts/update-metadata-uris.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

// Updated metadata URIs using Pinata gateway
const METADATA_UPDATES = [
  // Common Cards (1-11)
  { card_id: 1, name: "Jenna the Witch", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreic3367hzjjrz4juncjnwfidwyh7pit6av3uk5rxi5ir26lxpl6x7y" },
  { card_id: 2, name: "Annie the Bard", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidy3gkt7qxlwvdshmi44ewqt37lyhwqzgrblfvqx2szjg7ne6owzu" },
  { card_id: 3, name: "Arthak the Lizard Lancer", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreigcn22k7om5tf3xljpvglv4njlnwys2wfo5rskj5wx3qjmuowykpa" },
  { card_id: 4, name: "Astag the Boar", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreics6samd5xcz645ihrrfvmg7kepdjfcbn7d7a42jt4iu5lkviwfbe" },
  { card_id: 5, name: "Bella the Fairy", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreica6uwb7o22q7oulyficzuqc3glnjm4peqbj76o3hlw4f2oy3ysne" },
  { card_id: 6, name: "Gobo the Goblin Smuggler", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreih4wty22njhnlzaxvm76xqkqbk7bckljx6yhygrtvfvcnjnmex6ru" },
  { card_id: 7, name: "Leonard the Gate Guard", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreichgditiefbwxgjivyzb3tizytzizof6kgtpsp6vsr45u3ffnollm" },
  { card_id: 8, name: "Lynwen the Elven Ranger", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidyt3wka3v2earhrhkimmribilsaupjybm32mcg7qladj75jotxwy" },
  { card_id: 9, name: "Robert the Farmer", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreids7icrbvdrlrfmg37xy4j3gwdp2q2r3rah6oawllflgzfm6bbhue" },
  { card_id: 10, name: "Simmi the Slime", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreid7rcug2fhlfmbxzfabc5bb4gf62g53lixxnkhocn2xldgqunrksi" },
  { card_id: 11, name: "Zolkhan the Blacksmith", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreib6452k4sglh2xdjpiv55tnhhbwnntda6v75na4xkypihxuhdozha" },

  // Uncommon Cards (12-16)
  { card_id: 12, name: "Baal the Fire Spirit", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreigz5mujoc26tth5di7g654h6updzohzjs6uofeh3jbj433kajqns4" },
  { card_id: 13, name: "Lysven from Mist Wood", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreifg6usemuegpgc5bsn2r4ewrnj5qo4rxj3ul4xrbafkztagu5lsia" },
  { card_id: 14, name: "Takeshi the Ronin", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreifnleummmtuldd2v7poser6ok3om4u5stvue3dcicfm3ch7pf5fcy" },
  { card_id: 15, name: "Thorur the Treant", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiauqj6stkvrcjbq25xntitv2masfgyybpjh4ndqfrf2slrsfmjxke" },
  { card_id: 16, name: "Valar the Assassin", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreic4lbtz37vljla3stnnkmftuh2gvim54xijf4g75be4swmmjghrjq" },

  // Rare Cards (17-23)
  { card_id: 17, name: "Aster the Ice Mage", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidnjigdztceu3er5fq3y6rk6dno3rdbqnxmpx7ebefd3e4eaqhise" },
  { card_id: 18, name: "Ether the Unicorn", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiead2ts6urd4tkjphmpy63qffqg7gxkuugiwlkzrcgfxpl47dkequ" },
  { card_id: 19, name: "Galadryn the Elven Archer", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreihoioadtpl7nwbxepi3u3myvmqc67uwfh2ouzh43e2ddusizfowqu" },
  { card_id: 20, name: "Gladius the Flame Warrior", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreigbrehomq2id7sya6kn4lurxzcmcojbv7nh4ko6zl4rr4o67ra3zu" },
  { card_id: 21, name: "Korthu the Barbarian", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreic66boc7sdbxvusx32gm5khlqub7eto6swtcspvgfgtltpwtipmby" },
  { card_id: 22, name: "Mogul Twin Axe", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicthv5opg47ak4uqql75vlsjtf2pm3ppadkmzlccdeueurdcmjlfa" },
  { card_id: 23, name: "Tord the Rock", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreiae2u3kbtzedpze2qo7ljtt2a4wms34vws3bikbow5wylxuit3hii" },

  // Legendary Cards (24-28)
  { card_id: 24, name: "Astrid the Valkyrie", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreibi6avlfbavkkyylnbstdym62vaz74f52xrig3zyyqme65xd6uc64" },
  { card_id: 25, name: "Behemoth the Beast", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicwtzxgxagb65qf5wezznptl4h6swss5chf74jeqc34d4bq4lnw7y" },
  { card_id: 26, name: "Lucif the Demon King", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreihgpukkqie2wcpgi75is6qygfeuzwswrdwbjqipwvwzpgdqledzau" },
  { card_id: 27, name: "Mothru the Moth Titan", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreicoule7jnp4f6b4noqwhsfcogjhymyybqreetlvpyrvdvysjpma6a" },
  { card_id: 28, name: "Oniryu the Hell Samurai", metadata_uri: "https://amethyst-efficient-orca-899.mypinata.cloud/ipfs/bafkreidc57luzvylzrpaqx7ulh63dasqt2zmoqrxai7ofqjkawkvnqv6sm" },
];

async function updateMetadataUris() {
  console.log("===========================================");
  console.log("  Update Cards Metadata URI Script");
  console.log("===========================================\n");

  console.log("Connecting to database...");
  
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  console.log("Connected to database.\n");
  console.log(`Updating ${METADATA_UPDATES.length} cards with new metadata URIs...\n`);

  let updated = 0;
  let notFound = 0;

  try {
    for (const card of METADATA_UPDATES) {
      // Update card by card_id
      const [result] = await connection.execute(
        "UPDATE cards SET metadata_uri = ? WHERE card_id = ?",
        [card.metadata_uri, card.card_id]
      );

      if (result.affectedRows > 0) {
        console.log(`[${card.card_id}] Updated: ${card.name}`);
        updated++;
      } else {
        console.log(`[${card.card_id}] NOT FOUND: ${card.name}`);
        notFound++;
      }
    }

    console.log("\n===========================================");
    console.log("  Update Summary");
    console.log("===========================================");
    console.log(`  Updated: ${updated}`);
    console.log(`  Not Found: ${notFound}`);
    console.log(`  Total: ${METADATA_UPDATES.length}`);
    console.log("===========================================\n");

  } catch (error) {
    console.error("Error updating cards:", error);
    throw error;
  } finally {
    await connection.end();
    console.log("Database connection closed.");
  }
}

// Run the script
updateMetadataUris()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Update failed:", error);
    process.exit(1);
  });
