import fs from 'node:fs/promises';
import { build, transform } from 'esbuild';
import sharp from 'sharp';

const read = (filename) => fs.readFile(filename, 'utf8');
const json = async (name) => JSON.parse(await read(`data/${name}.json`));
const schematics = await json('schematics');
const locations = await json('locations');
const icons = await json('location_icons');
const known = new Map();
for (const [region, list] of Object.entries(locations)) {
	for (const { location, locationType, url } of list) {
		known.set(location.trim().toLowerCase(), { region, locationType, url });
	}
}

const mapLinks = [
	/^https:\/\/mapgenie\.io\/dune-awakening\/maps\/arrakis\?locationIds=\d+$/,
	/^https:\/\/gamesomg\.com\/dune-awakening-polar-sink-map\/#pin=[a-f0-9]{8}$/,
	/^https:\/\/dune\.gaming\.tools\/testing-stations\/dungeon_\w+$/,
];
const itemLink = /^https:\/\/(dune\.gaming\.tools\/items|cncgaming\.online\/games\/dune-awakening\/items)\/\w+$/;

// Each source is stored once. Item-specific directions stay with the schematic.
const sites = [],
	siteIds = new Map();
function source(text) {
	const [description, direct, zone] = text.split('|');
	const tag = description.match(/<loc>(.*?)<\/loc>/);
	const name = (tag?.[1] ?? description).trim();
	if (!name || name === '?') return [];
	const note = tag ? description.replace(tag[0], '').trim() : '';
	const found = known.get(name.toLowerCase());
	const region = zone || found?.region || '';
	const url = direct || found?.url || '';
	if (url && !mapLinks.some((pattern) => pattern.test(url))) throw Error(`Invalid pin for ${name}`);
	const key = JSON.stringify([name.toLowerCase(), region, url]);
	if (!siteIds.has(key)) {
		siteIds.set(key, sites.length);
		sites.push({ name, region, url, kind: direct ? 'Camp' : found?.locationType || '' });
	}
	return [[siteIds.get(key), note]];
}

// Cacheable, independent images allow the browser to skip unseen tiers and pages.
const photos = new Map();
const entries = [];
for (const [tier, list] of Object.entries(schematics)) {
	for (const item of list.slice().sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
		const { name, types, image, location, url, addedIn } = item;
		if (!itemLink.test(url)) throw Error(`Invalid link for ${name}`);
		if (image) {
			if (!/^[a-f0-9]{64}\.png$/.test(image)) throw Error(`Invalid image for ${name}`);
			photos.set(image, image.slice(0, 16));
		}
		entries.push([
			tier,
			name,
			types[0] || 'Other',
			types[1] || '',
			photos.get(image) || '',
			url,
			location.flatMap(source),
			...(addedIn ? [addedIn] : []),
		]);
	}
}
if (new Set(photos.values()).size !== photos.size) throw Error('Image prefix collision');
await fs.mkdir('assets/items', { recursive: true });
await Promise.all(
	[...photos].map(([file, key]) =>
		sharp('images/' + file)
			.resize(208, 208, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 82, alphaQuality: 80 })
			.toFile(`assets/items/${key}.webp`),
	),
);

const catalog = { sites, entries, icons: Object.fromEntries(icons.map((i) => [i.name, i.image])) };
const bundle = await build({
	entryPoints: ['src/app.js'],
	bundle: true,
	minify: true,
	write: false,
	target: 'es2020',
});
const css = await transform(await read('src/site.css'), { loader: 'css', minify: true });
const html = (await read('index.template.html'))
	.replace('/* STYLE */', () => css.code)
	.replace('/* DATA */', () => JSON.stringify(catalog).replaceAll('<', '\\u003c'))
	.replace('/* SCRIPT */', () => bundle.outputFiles[0].text);
await fs.writeFile('index.html', html);
console.log(
	`Built ${entries.length} schematics and ${photos.size} thumbnails. HTML with styles, code and data: ${Buffer.byteLength(html)} bytes.`,
);
