import { saveKeys } from '../../src/progress.js';
import { updateSites } from './sites.js';
import { locationLookup } from './locations.js';

const normalize = (name) => name.trim().replaceAll('’', "'");
const title = (name) => normalize(name).toLowerCase().replaceAll('-', ' ');
const releases = new Map([['1.6.0', 'Blood and Ice']]);

export function classify({ id, name, categories }) {
	const [group, category, sub] = categories[0].split('/');
	const labels = {
		lightarmor: 'Light', heavyarmor: 'Heavy', stillsuits: 'Stillsuit', utilitywearables: 'Radiation Suit',
		ranged: 'Ranged', melee: 'Melee', armor: 'Armor', vehicle: 'Vehicle', misc: 'General',
		cartographytools: 'Scanner', consumables: 'Consumable', suspensor: 'Suspensor',
		shield: 'Shield', powerpack: 'Power Pack', cutteray: 'Cutteray', compactor: 'Compactor',
	};
	if (group === 'weapons') {
		if (['shortblades', 'longblades'].includes(category)) return ['Weapon', 'Melee'];
		if (['rifles', 'sidearms', 'heavyweapons', 'scatterguns'].includes(category)) return ['Weapon', 'Ranged'];
	}
	if (group === 'vehicles') {
		if (category.endsWith('ornithopter')) return ['Vehicle', 'Aerial'];
		if (['buggy', 'sandbike', 'sandcrawler', 'treadwheel'].includes(category)) return ['Vehicle', 'Land'];
	}
	if (group === 'garment' && labels[category]) return ['Armor', labels[category]];
	if (group === 'augment') {
		if (labels[category]) return ['Augment', labels[category]];
		if (category === 'tool' && /_(powerpack|shield)\d/.test(id))
			return ['Augment', id.includes('powerpack') ? 'Power Pack' : 'Shield'];
	}
	if (group === 'utility') {
		for (const [pattern, kind] of [
			[/Literjon/, 'Water Container'], [/Reaper|Dew Scythe/, 'Dew Reaper'],
			[/Extractor/, 'Fluid Extractor'], [/Bloodbag/, 'Bloodbag'],
			[/Stilltent/, 'Stilltent'], [/^Clapper /, 'Thumper'], [/^The Last Joint$/, 'Repair Tool'],
		]) if (pattern.test(name)) return ['Tool', kind];
		const kind = labels[sub] ?? labels[category];
		if (kind) return ['Tool', kind];
	}
	throw Error('Review new item type for ' + id + ' (' + categories.join(', ') + ')');
}

function index(rows, key) {
	const result = new Map();
	for (const row of rows) {
		const id = key(row);
		if (!id || result.has(id)) throw Error('Missing or duplicate source ID: ' + id);
		result.set(id, row);
	}
	return result;
}

function findSchematic(cnc, item) {
	const matches = cnc.has(item.id) ? [cnc.get(item.id)] :
		[...cnc.values()].filter((x) => x.tier === item.tier && title(x.name) === title(item.name));
	const record = matches[0];
	if (matches.length !== 1 || title(record.name) !== title(item.name) || record.tier !== item.tier)
		throw Error('No unambiguous CNC schematic matching ' + item.id + ' (' + item.name + ')');
	return record;
}

export function checkProgress(old, next) {
	const keys = new Set();
	const byURL = index(Object.values(next).flat(), (x) => x.url);
	for (const [tier, list] of Object.entries(next)) {
		for (const item of list) {
			const key = saveKeys(tier, item.name)[0];
			if (keys.has(key)) throw Error('Duplicate save key: ' + key);
			keys.add(key);
			const sites = item.location.map((s) => {
				const match = s.match(/^<loc>([^<>|]+)<\/loc>(?: [^<>|]+)?(\|\|[^<>|]+)?$/);
				if (!match) throw Error('Invalid location for ' + item.name + ': ' + s);
				return match[1].toLowerCase() + (match[2] ?? '');
			});
			if (!sites.length || new Set(sites).size !== sites.length)
				throw Error('Missing or duplicate site for ' + item.name);
		}
	}
	if (!byURL.size) throw Error('Empty catalog');
	for (const [tier, list] of Object.entries(old)) {
		for (const item of list) {
			const updated = byURL.get(item.url);
			if (!updated) throw Error('Missing prior schematic. Review ' + item.name + ' (' + item.url + ')');
			if (!next[tier]?.includes(updated) || saveKeys(tier, item.name)[0] !== saveKeys(tier, updated.name)[0])
				throw Error('Review tier or add a save alias in src/progress.js: ' + item.name + ' → ' + updated.name);
		}
	}
}

export function derive(data, old, locations) {
	const { catalog, loot, tracker, cnc, rewards } = data;
	const { fixed, locations: sites } = updateSites({ ...data, locations });
	const review = { unconfirmedPolarWrecks: [], unmatchedSchematics: [] };
	const sources = locationLookup(data, fixed, review);
	const rows = index(tracker.rows, (x) => x.item);
	const records = index(loot.schematics, (x) => x[0]);
	const previous = index(Object.values(old).flat(), (item) => item.url);
	const tiers = Object.fromEntries(Object.keys(old).map((tier) => [tier, []]));
	const images = new Map();
	const included = new Set();
	const matched = new Set();
	const catalogIds = index(catalog.items, (x) => x.id);
	for (const id of rows.keys()) {
		if (!catalogIds.has(id)) throw Error('UHG schematic missing from the item catalog: ' + id);
	}
	const itemBase = 'https://dune.gaming.tools/items/';

	function add(x, schematic, types, location, url = itemBase + x.id) {
		const tier = tracker.metals[x.tier];
		if (!tiers[tier]) throw Error('Unknown tier for ' + x.name);
		if (matched.has(schematic.key)) throw Error('Two items share schematic ' + schematic.key);
		matched.add(schematic.key);
		included.add(x.id);
		const item = { name: normalize(x.name), types, location, url, image: previous.get(url)?.image };
		if (x.addedIn) item.addedIn = releases.get(x.addedIn) ?? x.addedIn;
		if (!item.addedIn && previous.get(url)?.addedIn) item.addedIn = previous.get(url).addedIn;
		images.set(url, schematic.icon);
		tiers[tier].push(item);
	}

	const sets = new Map();
	for (const x of catalog.items) {
		if (!x.craftable || x.rarity !== 'Unique') continue;
		const row = rows.get(x.id);
		const entry = records.get(x.id);
		if (entry && (entry[3] !== 'Unique' || entry[2] !== x.tier || entry[1] !== x.name ||
			entry[4] !== (x.addedIn ?? '')))
			throw Error('Catalog and loot tables disagree on ' + x.id);
		if (row && (row.tier !== x.tier || title(row.name) !== title(x.name)))
			throw Error('UHG and item catalog disagree on ' + x.id);
		const set = row?.srcnote?.QST?.match(/^(Advanced .+) quest chain$/);
		if (set) {
			// One quest schematic teaches the whole class set.
			const id = x.id.replace(/_(boots|gloves|helmet|bottom|top)$/, '');
			const pack = cnc.get(id);
			if (!pack?.name.endsWith('Armor Set') || pack.tier !== x.tier)
				throw Error('Review class set for ' + x.id);
			if (!sets.has(id)) sets.set(id, { pack, quest: set[1], types: classify(x), count: 0 });
			sets.get(id).count++;
			continue;
		}
		const record = findSchematic(cnc, x);
		add(x, record, classify(x), sources(x, row));
	}
	for (const [id, { pack, quest, types, count }] of sets) {
		if (count !== 5) throw Error('Check the ' + count + ' quest pieces in ' + pack.name);
		const url = 'https://cncgaming.online/games/dune-awakening/items/' + pack.key;
		add({ id, ...pack }, pack, types, ['<loc>' + quest + '</loc> Complete the class questline||Class quests'], url);
	}

	// Unique quest-only recipe omitted from the general loot and item feeds.
	// https://dune.gaming.tools/items/t6_augment_damage2_schematic
	const house = cnc.get('t6_augment_damage2');
	if (!house?.quest || house.tier !== 6) throw Error('Review House Heavy Caliber Upgrade quest reward');
	if (!included.has('t6_augment_damage2'))
		add({ ...house, id: house.key.toLowerCase() }, house, ['Augment', 'Ranged'],
			['<loc>Of Politics and Recollection</loc> One-time quest reward · Grade 1||Overland']);

	for (const id of [...rewards.keys(), ...loot.schematics.filter((s) => s[3] === 'Unique').map((s) => s[0])]) {
		if (!included.has(id)) throw Error('Missing unique from item catalog: ' + id);
	}
	for (const s of cnc.values()) {
		if (!matched.has(s.key) && s.tier) review.unmatchedSchematics.push({ id: s.key, name: s.name });
	}
	for (const list of Object.values(tiers)) list.sort((a, b) => a.name.localeCompare(b.name, 'en'));
	checkProgress(old, tiers);
	return { schematics: tiers, locations: sites, images, review };
}
