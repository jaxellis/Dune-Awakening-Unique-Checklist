# Dune Awakening - Unique Schematics Checklist

> **📋 Interactive checklist tool for tracking all unique schematics across Arrakis**

This repository contains the source code for the Dune Awakening Unique Schematics Checklist web application. This is a static site that helps players track their progress collecting unique schematics in Dune: Awakening.

## 🌐 Live Site

**👉 [Visit the Live Checklist](https://jaxellis.github.io/Dune-Awakening-Unique-Checklist/)**

*Note: This repository contains the source code. For the interactive checklist, visit the live site above.*

## ✨ Features

- **📊 Complete Schematic Tracking** - Track all unique schematics organized by material tier (Copper, Iron, Steel, Aluminum, Duraluminum, Plastanium)
- **🔍 Search & Filter** - Quickly find schematics by name, type, or location
- **💾 Local Storage** - Your progress is automatically saved in your browser
- **📥 Export/Import** - Export your progress to share between devices or create backups
- **↩️ Undo/Redo** - Easily correct mistakes with full undo/redo support
- **👁️ Hide Checked Items** - Focus on what you still need to collect
- **📍 Farming Locations** - Access a sidebar with farming locations organized by region
- **📈 Progress Tracking** - Real-time progress percentage and completion stats
- **🎨 Modern UI** - Clean, responsive design optimized for desktop and mobile

## 🎮 How to Use

1. Visit the [live site](https://jaxellis.github.io/Dune-Awakening-Unique-Checklist/)
2. Use a card’s checkbox to track an item. Open the card for its sources and wiki link.
3. Pick a farming site or search by region. The arrows beside mapped sites and the location names on cards open MapGenie. **Most missing first** ranks sources by uncollected schematics, including sources without a map pin.
4. Use **Manage progress** in the header for backups and collection-wide actions. Undo and redo support Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z.

## 📁 Project Structure

```
├── data/
│   ├── schematics.json      # All unique schematic data
│   ├── locations.json       # Farming location information
│   └── location_icons.json  # Location icon mappings
├── images/                  # Source images and location icons
├── assets/                  # Landscape and built WebP thumbnails
├── src/                     # App, storage, rendering and CSS
├── tests/                   # Data, save compatibility and browser tests
├── python scripts/          # Utility scripts for data management
├── index.template.html      # Editable page
├── build.js                 # Static build
└── index.html               # Generated GitHub Pages entry point
```

## 🛠️ Development

The generated site uses vanilla JavaScript and relative asset paths. Open `index.html` directly for a preview. To change the site, edit `src/`, `index.template.html` or the JSON data and rebuild with Node.js 22+.

```sh
npm ci
npm run build
npm test
```

For the browser suite, install the matching headless Chromium once with `npx playwright-core install chromium --only-shell`, then run `npm run test:browser`. This serves the build locally at the GitHub Pages project path in a temporary browser profile.

### GitHub Pages

Keep the generated `index.html` and `assets/` together with the location icons in `images/` when publishing from the repository root. The build bundles the CSS, code and compact catalog into the page. It generates WebP thumbnails separately so the browser can cache them and skip offscreen tiers. Hosting requires no Node.js runtime. The previous `scripts/` and `styles/` directories are unused by this build.

### Save compatibility

The checklist still uses `dune-awakening-checklist-v1` on the same browser origin and exports a JSON object of boolean flags. Loading a save leaves its bytes untouched. Keep saved keys stable when changing item names. Add aliases to `saveKeys` in `src/progress.js` and cover them in the compatibility tests.

The Stilltent retains its published underscore key and accepts the newer spelling. The two Wayfinder Helms inherit any old shared flag and can then be changed independently. A local preview, another browser or a different domain has separate storage. Use export and import to transfer progress.

### Python Scripts

The `python scripts/` directory contains utility scripts:

- `image.py` - Downloads schematic images from the wiki
- `update_file_names.py` - Legacy helper for the original script and stylesheet layout. The current build handles bundling directly.

## 📝 Data Sources

- Schematic data and images sourced from [awakening.wiki](https://awakening.wiki) and [Dune Gaming Tools](https://dune.gaming.tools/)
- Location data linked to [MapGenie Dune Awakening maps](https://mapgenie.io/dune-awakening)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

**Made for the Dune: Awakening community** 🏜️

*This is the source code repository. For the interactive checklist, visit the [live site](https://jaxellis.github.io/Dune-Awakening-Unique-Checklist/).*
