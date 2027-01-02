import { readFile, writeFile, rename } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { rewardsURL, parseRewards, parseThresholds } from './rewards.js';

const urls = {
	catalog: 'https://yieldworks.tools/item-catalog.json',
	loot: 'https://yieldworks.tools/schematic-loot.json',
	map: 'https://yieldworks.tools/schematic-loot-map-data.json',
	places: 'https://yieldworks.tools/schematic-loot-places.json',
	tracker: 'https://dune.unspeakablyhorriblegames.com/schematics',
	cnc: 'https://cncgaming.online/games/dune-awakening/items?cat=Schematics',
	polarMap: 'https://gamesomg.com/assets/data/dune-polar-sink-map.json',
	itemaps: 'https://itemaps.com/maps/dune-awakening',
	rewards: rewardsURL,
	patches: 'https://duneawakening.com/news/patch-notes/',
};

export async function download(url, limit = 16_000_000) {
	for (let attempt = 0; ; attempt++) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
			if (!res.ok) throw Error('HTTP ' + res.status);
			let size = 0;
			const parts = [];
			for await (const chunk of res.body) {
				size += chunk.length;
				if (size > limit) throw Error('Unexpected response size');
				parts.push(chunk);
			}
			return Buffer.concat(parts);
		} catch (err) {
			if (attempt === 2) throw Error(url + ' — ' + err.message);
			await wait(1000 * (attempt + 1));
		}
	}
}

// Read embedded records as data. Never run scripts from the source pages.
export function parseSchematics(html) {
	const rows = new Map();
	const pattern = /"key":"(\w+)","name":"([^"]+)","icon":"(\/dune\/icons\/[\w-]+\.webp)"(.{0,600}?)"aff"/g;
	for (const [, key, name, icon, details] of html.replaceAll('\\"', '"').matchAll(pattern)) {
		if (!details.includes('"kindLine":"Schematics"')) continue;
		const tier = Number(details.match(/Tier (\d+)/)?.[1]);
		const id = key.toLowerCase().replace(/_schematic$/, '');
		const record = { key, name: name.replace(/ Schematic$/, '').trim(), tier, icon, quest: details.includes('Quest reward') };
		// The page repeats identical records in its preview and full table.
		if (rows.has(id) && JSON.stringify(rows.get(id)) !== JSON.stringify(record))
			throw Error('Conflicting CNC records for ' + id);
		rows.set(id, record);
	}
	if (!rows.size) throw Error('CNC Gaming schematic records missing. Check page format.');
	return rows;
}

function parse(raw) {
	const data = {};
	for (const [name, url] of Object.entries(urls)) {
		if (!raw[name]) throw Error('Missing download for ' + name);
		if (url.endsWith('.json')) {
			try {
				data[name] = JSON.parse(raw[name]);
			} catch {
				throw Error('Invalid JSON at ' + url);
			}
		}
	}
	const embedded = raw.tracker.match(/const DATA = (\{[^\n]+\});/);
	if (!embedded) throw Error('UHG tracker data missing. Check page format.');
	const tracker = JSON.parse(embedded[1]);
	const patch = raw.patch.replace(/<[^>]+>/g, '').match(/Releases:\s*(\d+(?:\.\d+){2,})/)?.[1]
		?? raw.patch.match(/\b\d+\.\d+\.\d+\.\d+\b/)?.[0];
	if (!patch) throw Error('Could not identify the latest Funcom patch.');
	const versions = [data.catalog, data.loot, data.map, data.places].map((x) => x.version);
	if (!versions[0] || new Set(versions).size !== 1)
		throw Error('YieldWorks feeds are on different versions: ' + versions.join(', '));
	const series = (version) => version.split('.').slice(0, 2).join('.');
	if (series(patch) !== series(versions[0]))
		throw Error('Funcom ' + patch + ' and YieldWorks ' + versions[0] + ' cover different releases. Check ' + raw.patchURL);
	for (const [name, rows] of Object.entries({
		items: data.catalog.items, schematics: data.loot.schematics, drops: data.loot.drops,
		purchases: data.loot.purchases, layouts: data.places.layouts, tracker: tracker.rows,
	})) {
		if (!Array.isArray(rows) || !rows.length) throw Error('Missing or empty source table: ' + name);
	}
	return {
		...data, tracker, cnc: parseSchematics(raw.cnc), itemaps: raw.itemaps,
		rewards: parseRewards(raw.rewards), thresholds: parseThresholds(raw.rewards),
		info: {
			fetched: raw.fetched, patch, catalog: data.catalog.version,
			tracker: tracker.built, polarMap: data.polarMap.build,
			sources: { ...urls, patch: raw.patchURL },
		},
	};
}

export async function sources(cache, offline) {
	const file = cache + '/snapshot.json';
	if (offline) {
		try {
			return parse(JSON.parse(await readFile(file, 'utf8')));
		} catch (err) {
			if (err.code === 'ENOENT') throw Error('No cached snapshot. Run npm run data:verify online first.');
			throw err;
		}
	}
	const raw = { fetched: new Date().toISOString() };
	await Promise.all(Object.entries(urls).map(async ([key, url]) => {
		raw[key] = (await download(url)).toString();
	}));
	raw.patchURL = raw.patches.match(/href=["'](https:\/\/duneawakening\.com\/news\/[\w-]+-patch-notes\/)["']/)?.[1];
	if (!raw.patchURL) throw Error('Funcom patch list changed. Check ' + urls.patches);
	raw.patch = (await download(raw.patchURL)).toString();
	const result = parse(raw);
	await writeFile(file + '.tmp', JSON.stringify(raw));
	await rename(file + '.tmp', file);
	return result;
}
