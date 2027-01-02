import { saveKeys } from './progress.js';

export function loadCatalog({ entries, sites: definitions, icons }) {
	const tiers = new Map(),
		types = new Map();
	const sites = definitions.map((s, id) => ({ ...s, id, icon: icons[s.kind], items: [] }));
	const items = entries.map(([tier, name, type, sub, photo, url, locations, addedIn], id) => {
		const sources = locations.map(([index, note]) => ({ site: sites[index], note }));
		const search = [
			name,
			tier,
			type,
			sub,
			addedIn,
			...sources.flatMap(({ site, note }) => [site.name, site.region, site.kind, note]),
		]
			.join(' ')
			.toLowerCase().replaceAll('’', "'");
		const item = {
			id,
			tier,
			name,
			type,
			sub,
			addedIn,
			photo,
			url,
			sources,
			search,
			keys: saveKeys(tier, name),
		};
		if (!tiers.has(tier)) tiers.set(tier, []);
		tiers.get(tier).push(item);
		if (!types.has(type)) types.set(type, new Set());
		if (sub) types.get(type).add(sub);
		for (const { site } of sources) site.items.push(item);
		return item;
	});
	return {
		items,
		tiers,
		types,
		sites,
		all: { id: -1, name: 'All schematics', region: 'Arrakis', items },
	};
}
