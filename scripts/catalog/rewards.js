export const rewardsURL = 'https://duners.win/database/missions/landsraad/contribution/';

// Most reward icons use the crafted item's ID followed by "_schematic".
// Older schematic IDs instead name the recipe independently of the item.
const legacyIds = new Map([
	['schematic_uniqueforgefeet', 'combat_hark_medunique01_boots'],
	['schematic_uniqueforgelegs', 'combat_hark_medunique01_bottom'],
	['schematic_uniqueforgehands', 'combat_hark_medunique01_gloves'],
	['schematic_uniqueforgehead', 'combat_hark_medunique01_helmet'],
	['schematic_uniqueforgechest', 'combat_hark_medunique01_top'],
	['schematic_uniquecutteray5', 'miningtool_2h_unique_03'],
	['schematic_uniqueflamethrower', 'uniqueflamethrower'],
]);

function contributionTiers(html) {
	// Read the page's embedded JSON chunks without executing remote scripts.
	const chunks = html.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs);
	const data = Array.from(chunks, (m) => JSON.parse(m[1])[1]).join('');
	const match = data.match(/"tiers":(\[\{"tier":0.*?\}\]\}\])/s);
	if (!match) throw Error('Missing Landsraad reward tiers');
	const tiers = JSON.parse(match[1]);
	if (new Set(tiers.map((row) => row.tier)).size !== tiers.length) throw Error('Duplicate Landsraad tier');
	return [2, 4].map((tier) => {
		const row = tiers.find((entry) => entry.tier === tier - 1);
		if (![row?.threshold, row?.thresholdSolo].every((n) => Number.isSafeInteger(n) && n > 0))
			throw Error('Invalid Landsraad contribution thresholds for tier ' + tier);
		return [tier, row];
	});
}

export function parseThresholds(html) {
	const points = (n) => n.toLocaleString('en-US');
	return new Map(contributionTiers(html).map(([tier, row]) => [
		tier,
		points(row.threshold) + ' online / ' + points(row.thresholdSolo) + ' solo',
	]));
}

export function parseRewards(html) {
	const result = new Map();
	for (const [tier, row] of contributionTiers(html)) {
		const items = row.rewards.filter((reward) => reward.theme === 'unique');
		if (!items.length) throw Error('Empty Landsraad reward tier ' + tier);
		for (const item of items) {
			const icon = item.iconUrl.match(/\/items\/([a-z0-9_]+)\.webp(?:\?|$)/i);
			if (!icon) throw Error('Unrecognized Landsraad reward icon for ' + item.name);
			const key = icon[1].toLowerCase().replace(/_schematic$/, '');
			const id = legacyIds.get(key) ?? key;
			if (result.has(id)) throw Error('Duplicate Landsraad reward for ' + id);
			result.set(id, tier);
		}
	}
	return result;
}
