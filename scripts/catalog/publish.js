import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, copyFile, cp, readFile, writeFile, rename, unlink, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { loadCatalog } from '../../src/catalog.js';
import { download } from './sources.js';

const exists = async (file) => {
	try {
		return (await stat(file)).isFile();
	} catch (err) {
		if (err.code === 'ENOENT') return false;
		throw err;
	}
};

export async function artwork(item, icon, cache, offline, fetchImage = download) {
	if (!/^\/dune\/icons\/[\w-]+\.webp$/.test(icon)) throw Error('Invalid icon path for ' + item.name);
	const url = 'https://cncgaming.online' + icon;
	const file = createHash('sha256').update(url).digest('hex') + '.png';
	const path = join(cache, file);
	if (!await exists(path)) {
		if (offline) throw Error('Missing cached artwork for ' + item.name + '. Run online first.');
		const bytes = await fetchImage(url, 4_000_000);
		const img = sharp(bytes, { limitInputPixels: 4096 * 4096 });
		if ((await img.metadata()).format !== 'webp') throw Error('Expected WebP for ' + item.name);
		await writeFile(path + '.tmp', await img.png().toBuffer());
		await rename(path + '.tmp', path);
	}
	item.image = file;
	return path;
}

// Build in isolation. Only files referenced by the candidate go into its asset directories.
export async function stageCatalog(stage, cache, candidate, offline) {
	await mkdir(join(stage, 'data'));
	await mkdir(join(stage, 'images'));
	await mkdir(join(cache, 'art'), { recursive: true });
	const files = ['data/locations.json', 'data/schematics.json', 'index.html'];
	const { schematics, locations, images } = candidate;
	const items = Object.values(schematics).flat();
	const copied = new Set();
	for (const item of items) {
		if (item.image && !/^[a-f0-9]{64}\.png$/.test(item.image))
			throw Error('Invalid image name for ' + item.name);
		if (copied.has(item.image)) continue;
		let src = 'images/' + item.image;
		if (!item.image || !await exists(src)) {
			src = await artwork(item, images.get(item.url), join(cache, 'art'), offline);
			if (copied.has(item.image)) continue;
			if (!await exists('images/' + item.image)) files.push('images/' + item.image);
			else src = 'images/' + item.image;
		}
		copied.add(item.image);
		await copyFile(src, join(stage, 'images', item.image));
		files.push('assets/items/' + item.image.slice(0, 16) + '.webp');
	}

	for (const [name, value] of Object.entries({ locations, schematics }))
		await writeFile(join(stage, 'data', name + '.json'), JSON.stringify(value, null, 4) + '\n');
	const icons = await readFile('data/location_icons.json');
	await writeFile(join(stage, 'data/location_icons.json'), icons);
	for (const { image } of JSON.parse(icons)) {
		if (!/^[a-f0-9]{64}\.png$/.test(image)) throw Error('Invalid map icon');
		await copyFile(join('images', image), join(stage, 'images', image));
	}
	await copyFile('index.template.html', join(stage, 'index.template.html'));
	await cp('src', join(stage, 'src'), { recursive: true });
	await promisify(execFile)(process.execPath, [join(process.cwd(), 'build.js')], { cwd: stage });
	const html = await readFile(join(stage, 'index.html'), 'utf8');
	const built = loadCatalog(JSON.parse(html.match(/id="catalog">([^<]+)<\/script>/)[1]));
	if (built.items.length !== items.length) throw Error('Unexpected number of items in build');
	for (const site of built.sites) {
		if (site.items.length !== new Set(site.items).size) throw Error('Duplicate site ' + site.name);
		if (site.kind && (!site.icon || !await exists('images/' + site.icon)))
			throw Error('Missing map icon for ' + site.kind);
	}
	const changed = [];
	for (const file of files) {
		if (!await exists(file)) {
			changed.push(file);
			continue;
		}
		const a = await readFile(file), b = await readFile(join(stage, file));
		if (a.equals(b)) continue;
		if (/\.(html|json)$/.test(file) && a.toString().replaceAll('\r\n', '\n') === b.toString().replaceAll('\r\n', '\n')) continue;
		changed.push(file);
	}
	return changed;
}

// Each rename is local to the same filesystem. Write the page last and roll
// back replaced files if a later rename fails. Unreferenced assets are left alone.
export async function publish(stage, changed, root = process.cwd()) {
	if (new Set(changed).size !== changed.length) throw Error('Duplicate publication path');
	const applied = [];
	try {
		const files = changed.filter((name) => name !== 'index.html');
		if (changed.includes('index.html')) files.push('index.html');
		for (const file of files) {
			const dest = join(root, file);
			await mkdir(dirname(dest), { recursive: true });
			const backup = await exists(dest) ? join(stage, 'backup', file) : null;
			if (backup) {
				await mkdir(dirname(backup), { recursive: true });
				await copyFile(dest, backup);
			}
			await rename(join(stage, file), dest);
			applied.push({ dest, backup });
		}
	} catch (err) {
		const failures = [];
		for (const { dest, backup } of applied.reverse()) {
			try {
				if (backup) await rename(backup, dest);
				else await unlink(dest);
			} catch (rollback) {
				failures.push(rollback);
			}
		}
		if (failures.length) throw new AggregateError([err, ...failures], 'Incomplete rollback. Check ' + stage);
		throw err;
	}
}
