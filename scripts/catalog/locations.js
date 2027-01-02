const source = (site, note = '', region = '') =>
	'<loc>' + site + '</loc>' + (note ? ' ' + note : '') + (region ? '||' + region : '');

const shops = new Map([
	['Xingow', 'Breakers Yard'], ['Traj Axxari', 'Pinnacle Station'],
	['Tyg Rolsum', 'The Anvil'], ['Harkonnen Supply Clerk', 'Riftwatch'],
	['Zoe', 'The Crossroads Tradepost'], ['Myr Charki', "Griffin's Reach Tradepost"],
	['Atreides Steward', 'Helius Gate'],
]);

export function vendorSource(area, offers) {
	const { name, vendor } = area;
	if (!offers.length || !vendor) throw Error('Missing vendor offers for ' + name);
	const shop = shops.get(name);
	const currency = offers[0][3];
	const grades = new Set();
	const prices = offers.map(([, , price, unit, grade, estimate, pending]) => {
		if (!Number.isSafeInteger(price) || price <= 0 || typeof currency !== 'string' || !currency.trim() || unit !== currency ||
			(grade == null && offers.length > 1) ||
			estimate || pending || grades.has(grade) || (grade != null && ![1,2,3,4,5].includes(grade)))
			throw Error('Check price or grade for ' + name);
		grades.add(grade);
		return (grade ? 'G' + grade + ' · ' : '') + price.toLocaleString('en-US');
	});
	let note = (shop ? name + ' · ' : '') + prices.join(' / ') + ' ' + currency;
	if (vendor.landsraad) {
		const decree = vendor.access.match(/Exclusive .* Rights/)?.[0];
		if (!decree) throw Error('Check decree for ' + name);
		note += ' · Requires the ' + decree + ' decree';
	}
	if (name === 'Xingow') note += ' · Unlock through the Polar Sink story';
	const region = shop ? '' : vendor.places.map((p) => p.name).join(' / ');
	return source(shop || name, note, region);
}

function desertSites(places, loot) {
	// Pool numbers are local to a snapshot. Resolve all layouts to stable item IDs.
	const drops = new Set(loot.drops.filter(([, a]) => loot.areas[a].name === 'Deep Desert')
		.map(([i]) => loot.schematics[i][0]));
	const result = new Map();
	for (const [layout] of places.layouts) {
		for (const [site, , pools] of layout) {
			const name = site.name === 'Grid B4' ? 'The Bolthole' : site.name;
			if (!name || name.startsWith('Grid ')) throw Error('Check Deep Desert site ' + site.name);
			for (const pool of pools) {
				const [id, region] = places.pools[pool] ?? [];
				if (!Number.isInteger(pool) || region !== 'The Deep Desert' || !drops.has(id))
					throw Error('Invalid Deep Desert pool ' + pool + ' for ' + name);
				if (!result.has(id)) result.set(id, new Set());
				result.get(id).add(name);
			}
		}
	}
	return result;
}

function desertDrops(sites, row, tier) {
	const result = [];
	const add = (site, note) => result.push(source(site, note, 'Deep Desert'));
	for (const site of sites ?? []) {
		const kind = new Map([
			['Buried Testing Station', 'DDS'], ['Forgotten Cave', 'DDC'], ['Unrecovered Shipwreck', 'wreckDDL'],
		]).get(site);
		let note = '';
		if (kind) {
			const hint = row?.srcnote?.[kind];
			if (!hint) throw Error('Missing UHG confirmation for ' + site + ' tier ' + tier);
			const zones = hint.match(/PvE|PvP/g) ?? [];
			note = (zones.length === 1 ? zones[0] + ' · ' : '') + 'Weekly rotation';
		}
		add(site, note);
	}
	if (!sites && row?.srcnote?.DDS === 'PvE, some weeks')
		add('Buried Testing Station', 'PvE · Weekly rotation');
	if (row?.src.includes('wreckDDF')) add('Fallen Shipwrecks', '(tier ' + tier + ')');
	return result;
}

function treasure(hint) {
	if (hint?.startsWith('Deep Desert') && hint.includes('Hagga Basin'))
		return ['Hagga Basin', 'Deep Desert'].map((region) => source('Buried Treasure', '', region));
	const grades = [...(hint ?? '').matchAll(/\bG(\d+)\b/g)].map((m) => m[1]);
	if (!hint?.startsWith('Polar Cap') || !grades.length || new Set(grades).size !== grades.length ||
		grades.some((grade) => !/^[1-5]$/.test(grade)))
		throw Error('Check buried treasure table: ' + hint);
	const range = '12345'.endsWith(grades.join('')) ? grades[0] + '–5' : grades.join(', ');
	const label = grades.length === 1 ? 'grade ' + grades[0] : 'grades ' + range;
	return [source('Buried Treasure', 'Scan between the tundra and Ice Cap after storms (' + label + ')', 'Polar Sink')];
}

export function locationLookup({ loot, places, rewards, thresholds }, fixed, review) {
	const desert = desertSites(places, loot);
	const offers = Object.groupBy(loot.purchases, ([i]) => loot.schematics[i][0]);
	const drops = Object.groupBy(loot.drops, ([i]) => loot.schematics[i][0]);
	return ({ id, tier }, row) => {
		const result = [...(fixed.get(id) ?? [])];
		const has = (kind) => row?.src.includes(kind);
		const hint = row?.srcnote;
		const areas = new Set();
		for (const [, index, kind] of drops[id] ?? []) {
			const area = loot.areas[index];
			const fallen = loot.sources[kind].startsWith('Fallen Shipwreck');
			if (area.name === 'Hagga Basin') {
				if (fallen) {
					const wreckTier = hint?.wreckHGF?.match(/^tier (\d+) wrecks/)?.[1];
					result.push(source('Fallen Shipwrecks', wreckTier ? '(tier ' + wreckTier + ')' : ''));
				}
			} else if (area.name === 'Polar Sink') {
				// These mirror the Deep Desert event but lack a confirmed Polar spawn.
				if (fallen) review.unconfirmedPolarWrecks.push(id);
				else if (!has('PS')) throw Error('Check Polar Sink drop for ' + id);
			} else if (area.name === 'Deep Desert') {
				if (fallen && !has('wreckDDF')) throw Error('Check Deep Desert wreck for ' + id);
				if (!desert.has(id) && !fallen) throw Error('No Deep Desert layout for ' + id);
			} else if (area.name === 'Forgotten Testing Station') {
				if (!has('QST')) throw Error('Check gated lab for ' + id);
			} else {
				const code = area.name === 'The Facility' ? 'FAC' : area.name === 'The Old Quarry' ? 'OQ' : area.name.split(' ').pop();
				if (!area.url?.includes('/testing-stations/') || !(has(code) || (has('ALL') && area.map === 'overland')))
					throw Error('Check dungeon ' + area.name + ' for ' + id);
				areas.add(area.name);
			}
		}
		if (has('QST')) {
			const lab = hint.QST.match(/^Gated lab at Hagga ITS (\d+)$/);
			if (lab) result.push(source('Imperial Testing Station No. ' + lab[1], 'Lost Harvest · gated lab'));
			else result.push(source(hint.QST, 'Quest reward', has('PS') || has('FAC') ? 'Polar Sink' : 'Quests'));
		}
		if (areas.delete('The Facility')) result.push(source('The Facility'));
		for (const area of loot.areas) if (areas.has(area.name)) result.push(source(area.name));
		result.push(...desertDrops(desert.get(id), row, tier));
		if (has('BT')) result.push(...treasure(hint.BT));

		const vendors = Object.groupBy(offers[id] ?? [], ([, area]) => area);
		for (const [area, list] of Object.entries(vendors)) result.push(vendorSource(loot.areas[area], list));
		const reward = rewards.get(id);
		if (reward) {
			if (!thresholds?.get(reward)) throw Error('Missing contribution threshold for ' + id);
			result.push(source('Landsraad Tier ' + reward, thresholds.get(reward) + ' contribution points · Possible reward', 'Landsraad'));
		} else if (has('LR')) result.push(source('House representatives', 'Rotating contribution reward', 'Landsraad'));

		if ((has('VND') || has('VEN')) && !offers[id]) throw Error('Missing vendor offers for ' + id);
		if (!result.length) throw Error('No confirmed location for ' + id);
		return result;
	};
}
