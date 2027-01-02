import { saveKeys } from '../../src/progress.js';

export function index(rows, key) {
	const result = new Map();
	for (const row of rows) {
		const id = key(row);
		if (typeof id !== 'string' || !id.trim() || id !== id.trim() || result.has(id)) throw Error('Missing or duplicate source ID: ' + id);
		result.set(id, row);
	}
	return result;
}

export function parseSource(text) {
	const match = typeof text === 'string' &&
		text.match(/^<loc>([^<>|]+)<\/loc>(?: ([^<>|]+))?(?:\|([^<>|]*)\|([^<>|]+))?$/);
	if (!match || !match[1].trim() || match[1].trim() === '?' || (match[4] && !match[4].trim()))
		throw Error('Invalid location: ' + text);
	return match.slice(1).map((field) => field?.trim() ?? '');
}

export function checkProgress(old, next) {
	const keys = new Set(), aliases = new Set();
	const byURL = index(Object.values(next).flat(), (x) => x.url);
	for (const [tier, list] of Object.entries(next)) {
		if (!tier.trim() || !Array.isArray(list)) throw Error('Invalid tier: ' + tier);
		for (const item of list) {
			if (typeof item.name !== 'string' || !item.name.trim()) throw Error('Missing schematic name');
			const [key, alias] = saveKeys(tier, item.name);
			if (keys.has(key)) throw Error('Duplicate save key: ' + key);
			keys.add(key);
			if (alias) {
				if (aliases.has(alias) && alias !== 'wayfinder helm') throw Error('Duplicate alias: ' + alias);
				aliases.add(alias);
			}
			const sites = item.location.map((s) => {
				const [name, , , zone] = parseSource(s);
				return JSON.stringify([name.toLowerCase(), zone.toLowerCase()]);
			});
			if (!sites.length || new Set(sites).size !== sites.length)
				throw Error('Missing or duplicate site for ' + item.name);
		}
	}
	for (const alias of aliases)
		if (keys.has(alias)) throw Error('Save key shadows alias: ' + alias);
	if (!byURL.size) throw Error('Empty catalog');
	for (const [tier, list] of Object.entries(old)) {
		for (const item of list) {
			const updated = byURL.get(item.url);
			if (!updated) throw Error('Missing prior schematic. Review ' + item.name + ' (' + item.url + ')');
			if (!next[tier]?.includes(updated) || JSON.stringify(saveKeys(tier, item.name)) !== JSON.stringify(saveKeys(tier, updated.name)))
				throw Error('Review tier or add a save alias in src/progress.js: ' + item.name + ' → ' + updated.name);
		}
	}
}
