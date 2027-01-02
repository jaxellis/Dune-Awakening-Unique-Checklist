import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { classify, checkProgress } from '../scripts/catalog/derive.js';
import { vendorSource, locationLookup } from '../scripts/catalog/locations.js';
import { parseRewards, parseThresholds } from '../scripts/catalog/rewards.js';
import { parseSchematics } from '../scripts/catalog/sources.js';
import { artwork, publish } from '../scripts/catalog/publish.js';
import { updateSites } from '../scripts/catalog/sites.js';

async function temp(t) {
	const dir = await mkdtemp(join(tmpdir(), 'dune-test-'));
	t.after(() => rm(dir, { recursive: true, force: true }));
	return dir;
}

test('save guard blocks removals, accidental renames and duplicate keys or sources', () => {
	const item = { name: 'Young Sparky', url: 'example', location: ['<loc>Example</loc>'] };
	const data = { Duraluminum: [item] };
	const change = (overrides) => ({ Duraluminum: [{ ...item, ...overrides }] });
	checkProgress(data, change({ name: 'Young Sparky Mk5' }));
	assert.throws(() => checkProgress(data, change({ name: 'Another name' })), /save alias/);
	assert.throws(() => checkProgress(data, change({ url: 'different' })), /Missing prior/);
	assert.throws(() => checkProgress(data, { Duraluminum: [item, { ...item, url: 'copy' }] }), /Duplicate save/);
	assert.throws(() => checkProgress(data, change({ location: [...item.location, ...item.location] })), /duplicate site/);
});

test('CNC parser reads escaped schematic data, ignores equipment and fails on missing data', () => {
	const record = { key: 'T6_Example_Schematic', name: 'Example Schematic', icon: '/dune/icons/test.webp',
		kindLine: 'Schematics', sub: 'Tier 6', tags: ['Quest reward'], aff: '' };
	const source = JSON.stringify(JSON.stringify([record, { ...record, key: 'other', kindLine: 'Weapons' }]));
	const rows = parseSchematics(source);
	assert.equal(rows.size, 1);
	assert.equal(rows.get('t6_example').tier, 6);
	assert.equal(rows.get('t6_example').quest, true);
	assert.equal(parseSchematics(JSON.stringify([record, record])).size, 1);
	assert.throws(() => parseSchematics(JSON.stringify([record, { ...record, sub: 'Tier 5' }])), /Conflicting CNC/);
	assert.throws(() => parseSchematics('<html>Service unavailable</html>'), /missing/);
});

test('Landsraad tables retain only unique rewards and distinguish solo thresholds', () => {
	const tiers = [0, 1, 2, 3].map((tier) => ({
		tier, threshold: (tier + 1) * 1000, thresholdSolo: (tier + 1) * 500,
		rewards: [{ theme: 'component' }, { theme: 'unique', iconUrl: '/items/award' + tier + '_schematic.webp' }],
	}));
	const html = '<script>self.__next_f.push(' + JSON.stringify([1, JSON.stringify({ tiers })]) + ')</script>';
	assert.deepEqual([...parseRewards(html)], [['award1', 2], ['award3', 4]]);
	assert.equal(parseThresholds(html).get(4), '4,000 online / 2,000 solo');
	assert.throws(() => parseRewards(''), /Missing Landsraad/);
	tiers[2].tier = 1;
	const duplicate = '<script>self.__next_f.push(' + JSON.stringify([1, JSON.stringify({ tiers })]) + ')</script>';
	assert.throws(() => parseRewards(duplicate), /Duplicate Landsraad tier/);
});

test('vendor grades share one entry and inconsistent prices stop the update', () => {
	const vendor = { name: 'Xingow', vendor: {} };
	const offers = [[0, 0, 3200, 'Processed Ice', 1], [0, 0, 6600, 'Processed Ice', 5]];
	assert.match(vendorSource(vendor, offers), /Breakers Yard.*Xingow.*G1 · 3,200.*G5 · 6,600 Processed Ice/);
	assert.throws(() => vendorSource(vendor, [...offers, offers[0]]), /grade/);
	assert.throws(() => vendorSource(vendor, [[0, 0, -10, 'Solari']]), /price/);
	assert.throws(() => vendorSource(vendor, [...offers, [0, 0, 100, 'Processed Ice']]), /grade/);
	assert.throws(() => vendorSource(vendor, [[0, 0, 100, 'Solari', null], [0, 0, 200, 'Solari']]), /grade/);
	assert.throws(() => classify({ id: 'new', categories: ['garment/ranged'] }), /Review/);
	assert.throws(() => classify({ id: 'new', categories: ['unknown/type'] }), /Review/);
});

test('every named part of a combined drop requires its own matching pin', () => {
	const pin = { name: 'Fallen Shipwrecks', x: 1, y: 2, source: 'Corpse', rates: [[0, 0.5]] };
	const input = {
		locations: { Basin: [{ location: pin.name }] },
		map: { items: ['ID'], boards: { 'Hagga Basin': { pins: [pin] } } },
		loot: { areas: [{ name: 'Hagga Basin' }], sources: ['Corpse · Chest'],
			schematics: [['id']], drops: [[0, 0, 0]] },
		polarMap: { pins: [] }, itemaps: '',
	};
	assert.throws(() => updateSites(input), /No Hagga Basin pin for id \(Chest\)/);
	pin.rates[0][1] = 0;
	assert.throws(() => updateSites(input), /Invalid pin rate/);
	input.map.boards['Hagga Basin'].pins.push(pin);
	assert.throws(() => updateSites(input), /Duplicate pin coordinates/);
});

test('desert pools cannot silently pull another region or an unrelated schematic into a layout', () => {
	const data = {
		places: { layouts: [[[[{ name: 'Cave' }, 'chest', [0]]]]], pools: [['id', 'Hagga Basin']] },
		loot: { areas: [{ name: 'Deep Desert' }], schematics: [['id']], drops: [[0, 0, 0]], purchases: [] },
	};
	assert.throws(() => locationLookup(data), /Invalid Deep Desert pool/);
	data.places.pools[0] = ['another', 'The Deep Desert'];
	assert.throws(() => locationLookup(data), /Invalid Deep Desert pool/);
});

test('desert rotation deduplicates sites, and unverified Polar wrecks stay out', () => {
	const review = { unconfirmedPolarWrecks: [] };
	const layout = [[[{ name: 'Forgotten Cave' }, 'chest', [0]]]];
	const lookup = locationLookup({
		loot: { areas: [{ name: 'Polar Sink' }, { name: 'Deep Desert' }], schematics: [['id']], sources: ['Fallen Shipwreck', 'Chest'],
			drops: [[0, 0, 0], [0, 1, 1]], purchases: [] },
		places: { layouts: [layout, layout], pools: [['id', 'The Deep Desert']] }, rewards: new Map(),
	}, new Map(), review);
	const result = lookup({ id: 'id', tier: 6 }, { src: ['DDC'], srcnote: { DDC: 'PvE only' } });
	assert.deepEqual(result, ['<loc>Forgotten Cave</loc> PvE · Weekly rotation||Deep Desert']);
	assert.deepEqual(review.unconfirmedPolarWrecks, ['id']);
});

test('downloads and caches new artwork, rejects unexpected URLs and non-images', async (t) => {
	const cache = await temp(t);
	const icon = '/dune/icons/example.webp';
	const img = await sharp({ create: { width: 8, height: 8, channels: 4, background: 'red' } }).webp().toBuffer();
	const file = await artwork({}, icon, cache, false, async () => img);
	assert.equal((await sharp(file).metadata()).format, 'png');
	assert.equal(await artwork({}, icon, cache, true), file);
	await assert.rejects(artwork({}, 'https://other/file.png', cache, false), /Invalid icon/);
	await assert.rejects(artwork({}, '/dune/icons/bad.webp', cache, false, async () => Buffer.from('error')));
});

test('failed publication restores the previous files and removes only newly installed files', async (t) => {
	const root = await temp(t);
	const stage = join(root, 'stage');
	await mkdir(stage);
	await writeFile(join(root, 'existing'), 'old');
	for (const path of ['existing', 'new']) await writeFile(join(stage, path), 'candidate');
	await assert.rejects(publish(stage, ['existing', 'existing'], root), /Duplicate publication path/);
	assert.equal(await readFile(join(root, 'existing'), 'utf8'), 'old');
	await assert.rejects(publish(stage, ['index.html', 'existing', 'new'], root), { code: 'ENOENT' });
	assert.equal(await readFile(join(root, 'existing'), 'utf8'), 'old');
	await assert.rejects(readFile(join(root, 'new')), { code: 'ENOENT' });
});
