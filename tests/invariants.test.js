import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileCatalog } from '../scripts/catalog/compile.js';
import { loadCatalog } from '../src/catalog.js';
import {
	history, isChecked, mark, matchesType, parseProgress, restoreFilters, saveKeys,
} from '../src/progress.js';

const json = (name) => JSON.parse(readFileSync('data/' + name + '.json'));
const { catalog } = compileCatalog(json('schematics'), json('locations'), json('location_icons'));
const { items, sites, tiers } = loadCatalog(catalog);

test('the shipped graph equals the compiler output and both inverse indexes are exact', () => {
	const html = readFileSync('index.html', 'utf8');
	assert.deepEqual(JSON.parse(html.match(/id="catalog">([^<]+)<\/script>/)[1]), catalog);
	const second = loadCatalog(catalog);
	assert.notEqual(second.sites[0], sites[0]);
	assert.equal(catalog.sites.some((site) => 'items' in site), false);
	for (const [tier, list] of tiers) {
		const expected = items.filter((item) => item.tier === tier);
		assert.equal(list.length, expected.length);
		list.forEach((item, i) => assert.equal(item, expected[i]));
	}
	for (const site of sites) {
		const expected = items.filter((item) => item.sources.some((s) => s.site === site));
		assert.ok(expected.length > 0);
		assert.equal(site.items.length, expected.length);
		site.items.forEach((item, i) => assert.equal(item, expected[i]));
	}
});

// Each v1 key is absent, false or true. Only overlapping read/write
// sets can interfere, so enumerate each connected component separately.
function* assignments([key, ...rest]) {
	if (key === undefined) {
		yield { unknown: true };
		return;
	}
	for (const data of assignments(rest)) {
		yield data;
		yield { ...data, [key]: false };
		yield { ...data, [key]: true };
	}
}
test('mark is local, idempotent and round-trips on every save-key component', () => {
	const universe = [...items, ...['constructor', '__proto__'].map((name) => ({ keys: saveKeys('X', name) }))];
	const expected = (data, item) => {
		const key = item.keys.find((k) => Object.hasOwn(data, k));
		return key === undefined ? false : data[key];
	};
	for (const target of universe) {
		const related = universe.filter((item) => item.keys.some((k) => target.keys.includes(k)));
		const keys = [...new Set(related.flatMap((item) => item.keys))];
		for (const input of assignments(keys)) {
			assert.equal(isChecked(input, target), expected(input, target));
			for (const value of [false, true]) {
				const next = { ...input };
				mark(next, target, value);
				const restored = parseProgress(JSON.stringify(next));
				for (const item of related)
					assert.equal(isChecked(restored, item), item === target ? value : expected(input, item));
				for (const key of new Set([...Object.keys(input), ...Object.keys(restored)]))
					if (!target.keys.includes(key)) assert.equal(restored[key], input[key]);
				mark(next, target, value);
				assert.deepEqual(next, restored);
			}
		}
	}
});

test('all 231 bounded history shapes agree with a timeline and cursor for each transition', () => {
	const state = (id) => ({ [id]: true });
	for (let last = 0; last <= 20; last++) {
		for (let cursor = 0; cursor <= last; cursor++) {
			for (const action of ['commit', 'undo', 'redo']) {
				const timeline = Array.from({ length: last + 1 }, (_, i) => state(i));
				const h = history(timeline[0]);
				for (let i = 1; i <= last; i++) h.commit(timeline[i]);
				for (let i = last; i > cursor; i--) h.undo();
				let pos = cursor;
				if (action === 'commit') {
					timeline.splice(pos + 1, Infinity, state('new'));
					if (timeline.length > 21) timeline.shift();
					pos = timeline.length - 1;
					h.commit(state('new'));
				} else {
					pos = Math.max(0, Math.min(last, cursor + (action === 'undo' ? -1 : 1)));
					h[action]();
				}
				function check() {
					assert.deepEqual(h.data, timeline[pos]);
					assert.equal(h.canUndo, pos > 0);
					assert.equal(h.canRedo, pos < timeline.length - 1);
				}
				check();
				while (pos > 0) { h.undo(); pos--; check(); }
				while (pos + 1 < timeline.length) { h.redo(); pos++; check(); }
			}
		}
	}
	const input = { a: false }, h = history(input);
	input.a = true;
	h.commit(input);
	input.a = false;
	assert.equal(h.data.a, true);
	assert.throws(() => { h.data.a = false; }, TypeError);
	h.undo();
	assert.equal(h.data.a, false);
});

test('filters match the set predicate for every subset of two types and their four subtypes', () => {
	const types = new Map([['A', ['1', '2']], ['B', ['1', '2']]]);
	for (let mask = 0; mask < 64; mask++) {
		const main = { A: !!(mask & 1), B: !!(mask & 2), old: true, bad: 'true' };
		const sub = { 'A:old': true };
		const pairs = ['A:1', 'A:2', 'B:1', 'B:2'];
		pairs.forEach((pair, i) => { sub[pair] = !!(mask & (4 << i)); });
		const filters = restoreFilters(types, { main, sub });
		for (const pair of pairs) {
			const [type, name] = pair.split(':');
			const restricted = sub[type + ':1'] || sub[type + ':2'];
			const expected = (!main.A && !main.B) || (main[type] && (!restricted || sub[pair]));
			assert.equal(matchesType({ type, sub: name }, filters), expected);
		}
	}
});

test('compiler rejects ambiguous identities, invalid sources, links and incomplete cards', () => {
	const item = json('schematics').Copper[0];
	const icons = json('location_icons');
	const site = json('locations')['Eastern Shield Wall'][0];
	const compile = (rows, locations = {}) => compileCatalog({ Copper: rows }, locations, icons);
	for (const changes of [
		{ name: ' ' }, { url: 'invalid' }, { types: ['Tool'] }, { types: ['A:B', 'C'] },
		{ image: null }, { location: [] }, { location: ['<loc>?</loc>'] },
		{ location: ['<loc>Name</loc>', '<loc> name </loc> note'] },
		{ location: ['<loc>Name</loc>|bad|Zone'] }, { location: ['<loc>Name</loc>||Zone|extra'] },
	]) assert.throws(() => compile([{ ...item, ...changes }]));
	const other = { ...item, name: 'Other', url: item.url + '_other' };
	assert.throws(() => compile([item, { ...other, name: item.name.toUpperCase() }]), /Duplicate save/);
	assert.throws(() => compile([item, { ...other, url: item.url }]), /duplicate source/);
	assert.throws(() => compile([item, { ...other, image: item.image.slice(0, 16) + '0'.repeat(48) + '.png' }]), /collision/);
	assert.throws(() => compile([item], { A: [site], B: [site] }), /duplicate location/);
	assert.throws(() => compile([item], { A: [{ ...site, url: 'bad' }] }), /Invalid pin/);
	assert.throws(() => compile([item], { A: [{ ...site, locationType: 'missing' }] }), /Unknown location/);
});
