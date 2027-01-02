# Dune: Awakening – Unique Schematics Checklist

[Open the checklist](https://jaxellis.github.io/Dune-Awakening-Unique-Checklist/) to keep track of the schematics you’ve collected and plan your next farming run.

## Blood and Ice

The checklist covers **606 unique schematics** through [Funcom’s 1.6.05.1 hotfix](https://duneawakening.com/news/dune-awakening-blood-and-ice-expansion-patch-notes/). Search for **Blood and Ice** to see the 135 additions. Search for **Polar Sink** to find schematics available there. Some expansion schematics come from overland stations or Landsraad vendors.

Each schematic gets one checkbox across all grades, vendors, and drop sites. Each advanced class armor set is a single unlock. The **Augment** filter includes only augments with a unique schematic. Common recipes, finished gear rewards, and crafting materials are excluded.

## Where to go next

Turn on **Most missing first** under **Farming sites** to see which places have the most schematics you still need. Pick a site and check **Missing only** to see what’s left there. You can search by region or scroll through the sidebar without losing your place in the checklist.

Looking for a specific schematic? Select **All schematics** and search by name, tier, or item type. Open a card to see all its known sources. For instance, the card for Mendia's Boots lists both Miner's Watch and Imperial Testing Station No. 10.

Click a linked location on a card or the arrow beside a site to open its map. For the Deep Desert, check [this week’s layout](https://dune.gaming.tools/deep-desert) before travelling. The checklist covers possible sources across rotations. A site or item may be absent this week.

## Saving your progress

Tick the checkbox on a card when you find a schematic. The checklist saves automatically in this browser. You can undo a change with Ctrl/Cmd+Z and redo it with Ctrl/Cmd+Shift+Z.

If another tab changes your save, the checklist may ask you to repeat an edit. If a storage warning appears, export your progress before reloading or closing that tab. Browsers without Web Locks can still race during simultaneous edits, so use one tab at a time there.

Before clearing browser data or switching devices, open **Manage progress** (the gear icon) and choose **Export JSON**. Use **Import JSON** to restore the file. Older backups still work. Importing replaces the current checklist, so export it first if you want to keep both.

## Refresh the checklist

Run `npm ci` once from the repository root with Node.js 22 or newer. Then choose a command.

| Command | What it does |
| --- | --- |
| `npm run data:update` | Fetch current sources, validate the catalog, download missing art and rebuild the site. |
| `npm run data:verify` | Run the same checks and preview the differences without changing any tracked files. |
| `npm run data:apply` | Apply the last downloaded snapshot without fetching newer data. |
| `node scripts/catalog/run.js verify --offline` | Check against the cached snapshot without a network connection. |

For a preview, run `npm run data:verify` and open `.refresh/catalog/report.json`. It lists source URLs and versions, additions, before-and-after records, changed files and exclusions. Run `npm run data:apply` to use that snapshot. The next run replaces the report. Verification exits with **0** for a match, **1** for pending changes or **2** for an error.

The updater compares the four YieldWorks feeds and checks unique, craftable items against CNC schematic records. It combines fixed chest pins, Deep Desert layouts, quest and treasure records, Landsraad rewards and graded vendor offers. It preserves existing artwork and fetches missing icons from CNC Gaming. A temporary build checks images, map links and save keys before the updater replaces any files. The commands never commit or publish the site.

**After a patch**, compare the Funcom version and the feed versions in the report. A match means the checklist agrees with the downloaded data. Community sources can lag behind the game. Review unmatched CNC records for quest-only unlocks. These records also include common recipes and unused game files.

If a source changes format, a pin becomes ambiguous, or an existing schematic disappears or changes save key, the updater stops for review. Check the error and source links before retrying. Keep verified exceptions in [derive.js](scripts/catalog/derive.js), site directions in [sites.js](scripts/catalog/sites.js), and acquisition rules in [locations.js](scripts/catalog/locations.js). Direct edits to generated cards may be replaced on the next refresh.

## Working on the site

Open `index.html` for a local preview. It has its own save, separate from the live site.

To make changes, edit `index.template.html` for the page layout, `src/` for JavaScript and CSS, or `data/` for schematics and locations. Run these commands from the repository root with Node.js 22 or newer.

```sh
npm ci
npm run build
npm test
```

The build bundles the page into `index.html` and makes WebP thumbnails in `assets/items/` from the PNGs in `images/`. The browser loads images as they approach the viewport.

GitHub Pages serves the repository root, so commit the rebuilt page and any changed images with your edits.

If you rename a schematic, keep its old save key in [`saveKeys`](src/progress.js) and add a [compatibility test](tests/progress.test.js). Existing saves and JSON backups use those keys to identify collected items.

For the browser tests, install Chromium once with `npx playwright-core install chromium --only-shell`, then run `npm run test:browser`. The tests serve the built site locally at the same path it uses on GitHub Pages.

## Data sources

- [YieldWorks item catalog](https://yieldworks.tools/item-catalog.json) and [schematic loot tables](https://yieldworks.tools/?tool=loot) supply item IDs, rarity, release tags, drop pools and vendor offers. The refresh matched these records to [CNC Gaming’s game-file schematics](https://cncgaming.online/games/dune-awakening/items?cat=Schematics) and [UHG’s schematic tracker](https://dune.unspeakablyhorriblegames.com/schematics) for quest rewards, buried treasure, and rotating sources.
- [Method’s vehicle augment guide](https://www.method.gg/dune-awakening/how-to-get-vehicle-augments-in-dune-awakening-polar-cap-expansion) and [Funcom’s patch notes](https://duneawakening.com/news/dune-awakening-blood-and-ice-expansion-patch-notes/) confirm the Polar Sink treasure source. The loot tables list the same 19 fallen-shipwreck drops in the Deep Desert and Polar Sink. The checklist shows them only in the Deep Desert because the event remains unverified in the Polar Sink.
- The [House Heavy Caliber Upgrade](https://dune.gaming.tools/items/t6_augment_damage2_schematic) is a separate unique schematic awarded by [Of Politics and Recollection](https://dune.gaming.tools/story/sq_overlandmap/harklandsraadmission). It only appears as a quest reward.
- [Duners](https://duners.win/database/missions/landsraad/contribution/) supplies online and solo contribution thresholds and the reward lists. [Dune Gaming Tools tier 2](https://dune.gaming.tools/landsraad/tier-2), [tier 4](https://dune.gaming.tools/landsraad/tier-4), and [Method’s Landsraad rewards](https://www.method.gg/dune-awakening/landsraad/rewards) provide additional checks. Vendor prices are per grade where listed. Stock and decree availability can change.
- Hagga Basin pins use [MapGenie](https://mapgenie.io/dune-awakening), checked against [Itemaps](https://itemaps.com/maps/dune-awakening). Polar Sink pins use [GamesOMG](https://gamesomg.com/dune-awakening-polar-sink-map/). Dungeon maps and item details link to [Dune Gaming Tools](https://dune.gaming.tools/).

Game artwork belongs to its respective owners. New icons come from [CNC Gaming](https://cncgaming.online/games/dune-awakening). Earlier artwork came from [Awakening Wiki](https://awakening.wiki/) and [Dune Gaming Tools](https://dune.gaming.tools/).

[MIT License](LICENSE)
