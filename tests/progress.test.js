import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadCatalog } from '../src/catalog.js';
import { history, saveKeys, isChecked, mark, parseProgress, matchesType } from '../src/progress.js';

const html = readFileSync('index.html', 'utf8');
const catalog = loadCatalog(
	JSON.parse(html.match(/<script type="application\/json" id="catalog">([^<]+)<\/script>/)[1]),
);
const items = catalog.items;

test('build covers the current data with unique stable keys and valid local assets', () => {
	const data = JSON.parse(readFileSync('data/schematics.json'));
	assert.equal(items.length, Object.values(data).flat().length);
	assert.equal(new Set(items.map((i) => i.keys[0])).size, items.length);
	assert.ok(items.every((i) => isChecked({}, i) === false));
	for (const item of items) {
		assert.ok(item.photo && existsSync('assets/items/' + item.photo + '.webp'), item.name);
		assert.ok(item.sources.length, item.name);
		assert.ok(item.sub && item.type !== 'Other', item.name);
		assert.deepEqual(item.keys, saveKeys(item.tier, item.name));
	}
	for (const s of catalog.sites) {
		assert.equal(s.items.length, new Set(s.items).size, s.name);
		if (s.icon) assert.ok(existsSync('images/' + s.icon));
		if (!s.url) continue;
		const { protocol, hostname, pathname, search, hash } = new URL(s.url);
		assert.equal(protocol, 'https:');
		if (hostname === 'gamesomg.com') {
			assert.equal(s.region, 'Polar Sink');
			assert.equal(pathname, '/dune-awakening-polar-sink-map/');
			assert.match(hash, /^#pin=[a-f0-9]{8}$/);
		} else if (hostname === 'dune.gaming.tools') {
			assert.match(pathname, /^\/testing-stations\/dungeon_(ecolab_\d{3}|thefacility|thepit)$/);
		} else {
			assert.equal(hostname, 'mapgenie.io');
			assert.equal(pathname, '/dune-awakening/maps/arrakis');
			assert.match(search, /^\?locationIds=\d+$/);
		}
	}
	assert.ok(existsSync('assets/arrakis.webp'));
});
test('Blood and Ice tracks unique unlocks once across grades and farming sites', () => {
	const expansion = items.filter((i) => i.search.includes('blood and ice'));
	assert.equal(expansion.length, 135);
	assert.equal(expansion.filter((i) => i.type === 'Augment' && i.sub === 'Vehicle').length, 24);
	assert.equal(new Set(items.map((i) => i.url)).size, items.length);
	assert.ok(!items.some((i) => ['Thumper', 'Boots of Ginaz', 'Thermo-cap'].includes(i.name)));
	const facility = catalog.sites.find((s) => s.name === 'The Facility');
	assert.equal(facility.region, 'Polar Sink');
	assert.equal(facility.items.length, 55);
	const mask = expansion.find((i) => i.name === "Hannivar's Insulated Stillsuit Mask");
	assert.match(mask.search, /xingow .*g1 .*g5 .*processed ice/);
	assert.ok(mask.search.includes('exploring the polar cap'));
	assert.ok(expansion.find((i) => i.name === 'Flickering Aegis').search.includes('house scrip'));
	const house = items.find((i) => i.name === 'House Heavy Caliber Upgrade');
	assert.ok(house.search.includes('of politics and recollection'));
	assert.notEqual(house.keys[0], items.find((i) => i.name === 'Heavy Caliber Upgrade').keys[0]);
});
test('corrected schematic names round-trip the original collection keys', () => {
	const renames = [
		['Bene Gesserit Light Armor Set', 'bene gesserit armor set'],
		['Swordmaster Light Armor Set', 'swordmaster heavy armor set'],
		['Young Sparky Mk5', 'young sparky'],
		...['Boots', 'Garment', 'Gloves', 'Mask'].map((piece) => [
			'Saturnine Stillsuit ' + piece,
			'saturine stillsuit ' + piece.toLowerCase(),
		]),
	];
	for (const [name, oldKey] of renames) {
		const item = items.find((i) => i.name === name);
		const data = { [oldKey]: true };
		assert.ok(isChecked(data, item));
		mark(data, item, false);
		assert.deepEqual(data, { [oldKey]: false });
	}
});
test('published and interim Stilltent saves round-trip without losing unrecognized keys', () => {
	const item = items.find((i) => i.name === 'Double-sealed Stilltent');
	for (const key of ['double-sealed_stilltent', 'double-sealed stilltent']) {
		const data = { [key]: true, 'other schematic': false };
		assert.equal(isChecked(data, item), true);
		mark(data, item, false);
		const restored = parseProgress(JSON.stringify(data));
		assert.equal(restored[key], false);
		assert.equal(restored['other schematic'], false);
		assert.equal(isChecked(restored, item), false);
	}
});
test('both tiers can inherit a shared Wayfinder Helm flag and then change independently', () => {
	const helmets = items.filter((i) => i.name === 'Wayfinder Helm');
	assert.equal(helmets.length, 2);
	const data = { 'wayfinder helm': true };
	assert.deepEqual(
		helmets.map((i) => isChecked(data, i)),
		[true, true],
	);
	mark(data, helmets[0], false);
	assert.deepEqual(
		helmets.map((i) => isChecked(data, i)),
		[false, true],
	);
});
test('reject malformed progress, accept v1 JSON', () => {
	for (const raw of ['{', '[]', 'null', 'false', '{"a":1}', '{"a":{"b":true}}'])
		assert.throws(() => parseProgress(raw));
	assert.deepEqual(parseProgress('{"aren\\u0027s boots":true}'), { "aren's boots": true });
});
test('history holds 20 undo steps, drops stale redo and preserves the input', () => {
	const initial = {},
		state = history(initial);
	for (let j = 0; j < 21; j++) state.commit({ [j]: true });
	for (let j = 0; j < 21; j++) state.undo();
	assert.deepEqual(state.data, { 0: true });
	assert.equal(state.canUndo, false);
	state.redo();
	assert.deepEqual(state.data, { 1: true });
	state.commit({});
	assert.equal(state.canRedo, false);
	assert.deepEqual(initial, {});
});
test('multiple main types can apply different subfilters', () => {
	const filter = { main: { Armor: true, Weapon: true }, sub: { 'Armor:Light': true } };
	for (const i of items)
		assert.equal(
			matchesType(i, filter),
			i.type === 'Weapon' || (i.type === 'Armor' && i.sub === 'Light'),
		);
});
