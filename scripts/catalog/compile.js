import { checkProgress, index, parseSource } from './validate.js';

const mapLinks = [
	/^https:\/\/mapgenie\.io\/dune-awakening\/maps\/arrakis\?locationIds=\d+$/,
	/^https:\/\/gamesomg\.com\/dune-awakening-polar-sink-map\/#pin=[a-f0-9]{8}$/,
	/^https:\/\/dune\.gaming\.tools\/testing-stations\/dungeon_(?:ecolab_\d{3}|thefacility|thepit)$/,
];
const itemLink = /^https:\/\/(dune\.gaming\.tools\/items|cncgaming\.online\/games\/dune-awakening\/items)\/\w+$/;

const imageName = /^[a-f0-9]{64}\.png$/;
function validMap(url, region) {
	return typeof url === 'string' && mapLinks.some((pattern) => pattern.test(url)) &&
		(!mapLinks[1].test(url) || region === 'Polar Sink');
}

export function compileCatalog(schematics, locations, icons) {
	checkProgress({}, schematics);
	const symbols = index(icons, (i) => i.name);
	for (const { image, name } of icons)
		if (typeof image !== 'string' || !imageName.test(image)) throw Error('Invalid icon for ' + name);
	const known = new Map();
	for (const [region, list] of Object.entries(locations)) {
		for (const { location, locationType, url } of list) {
			const key = location.trim().toLowerCase();
			if (!region.trim() || !key || known.has(key)) throw Error('Missing or duplicate location: ' + location);
			if (!symbols.has(locationType)) throw Error('Unknown location type for ' + location);
			if (url !== '' && !validMap(url, region)) throw Error('Invalid pin for ' + location);
			known.set(key, { region, locationType, url });
		}
	}

	// Each source is stored once. Directions stay with the schematic.
	const sites = [], siteIds = new Map();
	function source(text) {
		const [name, note, direct, zone] = parseSource(text);
		const found = known.get(name.toLowerCase());
		const region = zone || found?.region || '';
		const url = direct || found?.url || '';
		const kind = direct ? 'Camp' : found?.locationType || '';
		if (kind && !symbols.has(kind)) throw Error('Missing icon for ' + kind);
		if (url && (!validMap(url, region) || (!direct && zone && zone !== found.region)))
			throw Error('Invalid pin for ' + name);
		const key = JSON.stringify([name.toLowerCase(), region.toLowerCase()]);
		if (!siteIds.has(key)) {
			siteIds.set(key, sites.length);
			sites.push({ name, region, url, kind });
		}
		const id = siteIds.get(key);
		if (sites[id].url !== url || sites[id].kind !== kind) throw Error('Conflicting pins for ' + name);
		return [id, note];
	}

	const photos = new Map(), entries = [];
	for (const [tier, list] of Object.entries(schematics)) {
		for (const item of list.slice().sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
			const { name, types, image, location, url, addedIn } = item;
			if (!itemLink.test(url)) throw Error('Invalid link for ' + name);
			if (typeof image !== 'string' || !imageName.test(image)) throw Error('Invalid image for ' + name);
			if (!Array.isArray(types) || types.length !== 2 || types[0] === 'Other' ||
				types.some((t) => typeof t !== 'string' || !t.trim() || t.includes(':')))
				throw Error('Invalid types for ' + name);
			if (addedIn !== undefined && typeof addedIn !== 'string') throw Error('Invalid release for ' + name);
			const sources = location.map(source);
			if (new Set(sources.map(([id]) => id)).size !== sources.length) throw Error('Duplicate site for ' + name);
			photos.set(image, image.slice(0, 16));
			entries.push([tier, name, ...types, photos.get(image), url, sources, ...(addedIn ? [addedIn] : [])]);
		}
	}
	if (new Set(photos.values()).size !== photos.size) throw Error('Image prefix collision');
	const catalog = { sites, entries, icons: Object.fromEntries(icons.map((i) => [i.name, i.image])) };
	return { catalog, photos };
}
