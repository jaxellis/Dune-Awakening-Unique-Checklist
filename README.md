# Dune: Awakening – Unique Schematics Checklist

[Open the checklist](https://jaxellis.github.io/Dune-Awakening-Unique-Checklist/) to keep track of the schematics you’ve collected and plan your next farming run.

## Where to go next

Turn on **Most missing first** under **Farming sites** to see which places have the most schematics you still need. Pick a site and check **Missing only** to see what’s left there. You can search by region or scroll through the sidebar without losing your place in the checklist.

Looking for a specific schematic? Select **All schematics** and search by name, tier, or item type. Open a card to see all its known sources. For instance, the card for Mendia's Boots lists both Miner's Watch and Imperial Testing Station No. 10.

Click a linked location on a card or the arrow beside a site to open its pin in MapGenie.

## Saving your progress

Tick the checkbox on a card when you find a schematic. The checklist saves automatically in this browser. You can undo a change with Ctrl/Cmd+Z and redo it with Ctrl/Cmd+Shift+Z.

Before clearing browser data or switching devices, open **Manage progress** (the gear icon) and choose **Export JSON**. Use **Import JSON** to restore the file. Older backups still work. Importing replaces the current checklist, so export it first if you want to keep both.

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

## Credits

Schematic data and artwork come from [Awakening Wiki](https://awakening.wiki/) and [Dune Gaming Tools](https://dune.gaming.tools/). Map links open [MapGenie](https://mapgenie.io/dune-awakening).

[MIT License](LICENSE)
