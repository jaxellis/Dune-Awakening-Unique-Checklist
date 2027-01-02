// YieldWorks sometimes labels a chest by the nearest surface landmark, even
// when it's in a different cave or at the end of a testing station.
const hagga = {
	'138333,-246835': ['The Weeping Chasm', 'on a corpse near The Red Maw, across the rift from CHOAM Mineral Extraction Facility #6'],
	'133857,-245925': ['The Weeping Chasm', 'on a corpse near The Red Maw'],
	'149586,-292451': ['Imperial Testing Station No. 29', 'at the end of the station'],
	'166082,-291929': ['Deserter Camp above Imperial Testing Station No. 29', 'in the cave'],
	'189798,-94592': ['Slaver Camp west of Runaway Station'],
	'250493,-319535': ["Kel's Fallback", "in the tunnel beneath Kel's Splinter"],
	'340115,-185354': ['Unmarked Outpost'],
	'337938,-185909': ['Unmarked Outpost'],
	'-35734,-191100': ['Beneath the Jumble', 'in the cave under Eastern Jumble'],
	'-89219,131692': ['Wreck of the Mithra'],
	'316115,100591': ['Imperial Testing Station No. 10'],
	'1408,-31538': ['The Anomaly'],
	'-300828,-209309': ['Mysa Tarill', 'at the temple'],
	'-426646,-202538': ['Rockwarren Village'],
	'86435,322414': ['Broken Stone Station', 'on the second floor of the north building'],
	'59229,223615': ['Imperial Testing Station No. 2'],
	'183837,292890': ['Eastern Safeway', 'at the cliff-top camp near Wali Hole, beside the crashed ornithopter'],
	'143955,226303': ['Crashed Ornithopter', 'above the camp west of the Wreck of the Alcyon'],
};

// First coordinate is the map link for sites with multiple containers.
const polar = [
	['Polar-cap Factory (west)', 'Use the ID band at the western ice processing quarry', '35768,66003'],
	['Polar-cap Factory (east)', 'Use the ID band at the eastern ice processing quarry', '127216,55132'],
	['Polar-cap Factory (south)', 'Check the three ID band chests at the southern ice processing quarry', '77467,94382', '94952,118075', '89491,124863'],
	['Bergschrund Gate', 'Small ultra rare chest', '92085,27456'],
	['Wreck of the Severny Krag', 'Ultra rare chest in the final room', '-147051,65760'],
	['Sealed Crevice', 'Small ultra rare chest', '105841,-181884'],
	['Near The Pendulum', 'Ultra rare chest about 165 m east of the cave marker', '112154,-37187'],
	['Bewt Mansion', 'Ultra rare chest', '132170,-147711'],
	['Unmarked Cave', 'Northwest of Cairn Manor, near the map edge', '-183421,-129382'],
	["Freeloader's Way", 'Search the corpse', '-125010,149590'],
	["Rondo's Quarry", 'Check the chest on the suspended platform', '-98950,-27899'],
	["Hannivar's Descent", 'Small ultra rare chest in the cave', '-16345,-15262'],
	['Shattered Way', 'Past the fire and cutteray door at the end of the cave', '-161499,38178'],
	['The Sook Garden', 'Small ultra rare chest', '-397,-94615'],
	["Bewt's Siphon", 'Two small ultra rare chests', '100229,-93707', '109664,-101679'],
	['Quietus Manor', 'Use the ID band to reach the chest', '-77705,-145597'],
	['Glasshouse Annex', 'Use the ID band to reach the chest', '-167419,-38976'],
	['Cairn Manor', 'Small ultra rare chest', '-162590,-101275'],
	['Aurora Manse', 'Ultra rare chest', '26767,-159717'],
	['Cliff Manor', 'Ultra rare chest', '75511,-51729'],
];

// These links point directly to chests. Their generic titles aren't unique.
const chests = {
	'Deserter Camp above Imperial Testing Station No. 29': '462183',
	'Slaver Camp west of Runaway Station': '462189',
	'Unmarked Outpost': '468227',
	'Crashed Ornithopter': '461366',
	'Eastern Safeway': '461369',
	'Wreck of the Ourea': '462212',
};

function haggaLinks(sites, html) {
	const pins = new Map();
	for (const [, id, label] of html.matchAll(/data-index-go="arrakis-(\d+)">([^<]+)<\/button>/g)) {
		if (pins.has(id)) throw Error('Duplicate Itemaps pin ' + id);
		pins.set(id, label.replaceAll('&#39;', "'").toLowerCase());
	}
	for (const site of sites) {
		const name = site.location;
		if (name === 'Fallen Shipwrecks') continue;
		let id = Object.hasOwn(chests, name) && chests[name];
		if (id) {
			if (!pins.get(id)?.endsWith('schematic chest')) throw Error(`Check Itemaps chest ${id} for ${name}`);
		} else {
			// A cave may have more than one named entrance. Keep the reviewed one.
			const matches = [...pins].filter(([, label]) => label === name.toLowerCase());
			id = matches.length === 1 ? matches[0][0] : site.url.split('locationIds=')[1];
			if (pins.get(id) !== name.toLowerCase()) throw Error(`Check Itemaps pin for ${name}, found ${matches.length} candidates`);
		}
		site.url = 'https://mapgenie.io/dune-awakening/maps/arrakis?locationIds=' + id;
	}
}

function polarLink(name, matches) {
	const id = matches[0]?.[0];
	if (matches.length !== 1 || !/^[a-f0-9]{8}$/.test(id))
		throw Error(`Check GamesOMG pins for ${name}, found ${matches.length}`);
	return 'https://gamesomg.com/dune-awakening-polar-sink-map/#pin=' + id;
}

const coords = (pin) => [pin.x, pin.y].join(',');

function polarSites(pins, sites, polarMap, add) {
	const remaining = new Map(pins.map((pin) => [coords(pin), pin]));
	for (const [name, note, ...points] of polar) {
		const site = sites.find((s) => s.location === name);
		if (!site) throw Error(`Missing Polar Sink location ${name}`);
		for (const point of points) {
			const pin = remaining.get(point);
			if (!pin) throw Error(`Check Polar Sink container at ${name} (${point})`);
			// GamesOMG uses rounded meters and sometimes groups adjacent chests.
			const matches = polarMap.pins.filter(([, kind, , , , , , pos]) =>
				['loot-unique', 'loot-ultra'].includes(kind) && pos &&
				Math.hypot(pos[0] - pin.x / 100, pos[1] - pin.y / 100) < 4);
			const url = polarLink(name + ' (' + point + ')', matches);
			if (point === points[0]) site.url = url;
			add(pin, name, note);
			remaining.delete(point);
		}
	}
	for (const pin of remaining.values()) {
		if (!/^(Buggy|Sand Bike|Light Ornithopter|Medium Ornithopter) Wreck$/.test(pin.source))
			throw Error(`Unknown Polar Sink site ${pin.name} (${coords(pin)})`);
		add(pin, 'Vehicle Wrecks', 'Search wrecked buggies, sandbikes and ornithopters||Polar Sink');
	}
	const yard = sites.find((s) => s.location === 'Breakers Yard');
	if (!yard) throw Error('Missing Polar Sink location Breakers Yard');
	yard.url = polarLink(yard.location, polarMap.pins.filter((p) => p[1] === 'tradepost' && p[4] === yard.location));
}

export function updateSites({ map, polarMap, itemaps, loot, locations }) {
	locations = structuredClone(locations);
	if (new Set(polarMap.pins.map(([id]) => id)).size !== polarMap.pins.length)
		throw Error('Duplicate GamesOMG pin ID');
	if (new Set(map.items.map((id) => id.toLowerCase())).size !== map.items.length)
		throw Error('Duplicate map item ID');
	const fixed = new Map();
	const basin = Object.entries(locations)
		.filter(([region]) => !['Polar Sink', 'Overland'].includes(region))
		.flatMap(([, sites]) => sites);
	haggaLinks(basin, itemaps);

	// Check both directions so missing pins and unexpected items fail the refresh.
	for (const region of ['Hagga Basin', 'Polar Sink']) {
		const pins = map.boards[region]?.pins;
		if (!pins?.length) throw Error(`YieldWorks map has no pins for ${region}`);
		if (new Set(pins.map(coords)).size !== pins.length) throw Error('Duplicate pin coordinates in ' + region);
		const drops = new Map();
		for (const [item, area, source] of loot.drops) {
			const kinds = loot.sources[source];
			if (loot.areas[area].name !== region || kinds.startsWith('Fallen Shipwreck')) continue;
			const id = loot.schematics[item][0];
			if (!drops.has(id)) drops.set(id, new Set());
			for (const kind of kinds.split(' · ')) drops.get(id).add(kind);
		}
		const seen = new Map();
		function add(pin, name, note) {
			const text = `<loc>${name}</loc>` + (note ? ' ' + note : '');
			if (![pin.x, pin.y].every(Number.isFinite) || !pin.rates?.length)
				throw Error(`Invalid loot pin for ${name} (${coords(pin)})`);
			const indices = new Set();
			for (const [index, rate] of pin.rates) {
				if (!Number.isInteger(index) || indices.has(index) || !Number.isFinite(rate) || rate <= 0 || rate > 1)
					throw Error('Invalid pin rate at ' + name);
				indices.add(index);
				const id = map.items[index]?.toLowerCase();
				if (!drops.get(id)?.has(pin.source)) throw Error(`Unexpected ${id ?? index} in ${pin.source} at ${name} (${coords(pin)})`);
				if (!seen.has(id)) seen.set(id, new Set());
				seen.get(id).add(pin.source);
				if (!fixed.has(id)) fixed.set(id, []);
				if (!fixed.get(id).includes(text)) fixed.get(id).push(text);
			}
		}

		if (region === 'Hagga Basin') {
			for (const pin of pins) {
				const [name, note] = hagga[coords(pin)] ?? [pin.name.replace(/^Near /, '')];
				const site = basin.find((s) => s.location.toLowerCase() === name.toLowerCase());
				if (!site) throw Error(`Unknown Hagga Basin site ${name} (${coords(pin)})`);
				add(pin, site.location, note);
			}
		} else {
			polarSites(pins, locations[region], polarMap, add);
		}
		for (const [id, kinds] of drops)
			for (const kind of kinds)
				if (!seen.get(id)?.has(kind)) throw Error(`No ${region} pin for ${id} (${kind})`);
	}

	const dungeons = new Set([...locations.Overland, ...locations['Polar Sink']].filter(
		(site) => site.url.includes('/testing-stations/'),
	));
	for (const { name, map, url } of loot.areas) {
		if (!url?.includes('/testing-stations/')) continue;
		if (!/^https:\/\/dune\.gaming\.tools\/testing-stations\/dungeon_[a-z0-9_]+$/.test(url))
			throw Error(`Unexpected dungeon URL for ${name}: ${url}`);
		if (map !== 'polar' && map !== 'overland') throw Error('Unknown dungeon region for ' + name);
		const region = map === 'polar' ? 'Polar Sink' : 'Overland';
		const site = locations[region].find((s) => s.location === name);
		if (!site) throw Error(`Add dungeon ${name} to ${region} in locations.json`);
		if (!dungeons.delete(site)) throw Error('Duplicate or unexpected dungeon ' + name);
		site.url = url;
	}
	for (const site of dungeons) throw Error(`No current dungeon map for ${site.location}`);
	return { locations, fixed };
}
