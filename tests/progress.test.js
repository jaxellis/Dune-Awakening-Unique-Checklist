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
		if (item.photo) assert.ok(existsSync('assets/items/' + item.photo + '.webp'));
		assert.deepEqual(item.keys, saveKeys(item.tier, item.name));
	}
	for (const s of catalog.sites) {
		if (s.icon) assert.ok(existsSync('images/' + s.icon));
		if (s.url)
			assert.match(
				s.url,
				/^https:\/\/mapgenie\.io\/dune-awakening\/maps\/arrakis\?locationIds=\d+$/,
			);
	}
	assert.ok(existsSync('assets/arrakis.webp'));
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
