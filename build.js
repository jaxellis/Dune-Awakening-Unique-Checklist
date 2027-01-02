import fs from 'node:fs/promises';
import { join } from 'node:path';
import { build, transform } from 'esbuild';
import sharp from 'sharp';
import { compileCatalog } from './scripts/catalog/compile.js';
import { publish } from './scripts/catalog/publish.js';

const read = (filename) => fs.readFile(filename, 'utf8');
const json = async (name) => JSON.parse(await read(`data/${name}.json`));
const { catalog, photos } = compileCatalog(
	await json('schematics'), await json('locations'), await json('location_icons'),
);
for (const icon of Object.values(catalog.icons)) await fs.access('images/' + icon);
const bundle = await build({
	entryPoints: ['src/app.js'],
	bundle: true,
	minify: true,
	write: false,
	target: 'es2020',
});
const css = await transform(await read('src/site.css'), { loader: 'css', minify: true });
const parts = {
	STYLE: css.code,
	DATA: JSON.stringify(catalog).replaceAll('<', '\\u003c'),
	SCRIPT: bundle.outputFiles[0].text,
};
const template = await read('index.template.html');
for (const key of Object.keys(parts))
	if (template.split(`/* ${key} */`).length !== 2) throw Error('Expected one template slot for ' + key);
const html = template.replace(/\/\* (STYLE|DATA|SCRIPT) \*\//g, (_, key) => parts[key]);

// Finish encoding every image before replacing any output. Keep backups on failure.
await fs.mkdir('.refresh', { recursive: true });
const stage = await fs.mkdtemp('.refresh/build-');
await fs.mkdir(join(stage, 'assets/items'), { recursive: true });
const files = [];
await Promise.all([...photos].map(async ([file, key]) => {
	const output = `assets/items/${key}.webp`;
	await sharp('images/' + file)
		.resize(208, 208, { fit: 'inside', withoutEnlargement: true })
		.webp({ quality: 82, alphaQuality: 80 })
		.toFile(join(stage, output));
	files.push(output);
}));
await fs.writeFile(join(stage, 'index.html'), html);
await publish(stage, [...files, 'index.html']);
await fs.rm(stage, { recursive: true, force: true });
console.log(
	`Built ${catalog.entries.length} schematics and ${photos.size} thumbnails. HTML with styles, code and data: ${Buffer.byteLength(html)} bytes.`,
);
