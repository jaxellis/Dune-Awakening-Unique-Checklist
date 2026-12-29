import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sources } from './sources.js';
import { derive } from './derive.js';
import { stageCatalog, publish } from './publish.js';

const cache = resolve('.refresh/catalog');
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));

function changes(old, next) {
	const existing = new Map(Object.values(old).flat().map((item) => [item.url, item]));
	const result = [];
	for (const item of Object.values(next).flat()) {
		const before = existing.get(item.url);
		if (!before) result.push({ added: item });
		else if (JSON.stringify(before) !== JSON.stringify(item)) result.push({ before, after: item });
	}
	return result;
}

async function run() {
	const [mode, ...args] = process.argv.slice(2);
	if (!['verify', 'update'].includes(mode) || args.some((arg) => arg !== '--offline'))
		throw Error('Use npm run data:verify or npm run data:update, optionally followed by -- --offline');
	const offline = args.includes('--offline') || process.env.npm_config_offline === 'true';
	await mkdir(cache, { recursive: true });
	const reportPath = join(cache, 'report.json');
	const report = { mode, offline };
	let stage;
	try {
		console.log(offline ? 'Reading cached data…' : 'Checking Funcom, YieldWorks, UHG, CNC Gaming, Duners, GamesOMG and Itemaps…');
		const input = await sources(cache, offline);
		report.info = input.info;
		console.log('Funcom ' + input.info.patch + ' | YieldWorks ' + input.info.catalog + ' | UHG ' + input.info.tracker);
		const old = await json('data/schematics.json');
		const locations = await json('data/locations.json');
		const candidate = derive(input, old, locations);
		report.review = candidate.review;
		stage = await mkdtemp(join(cache, 'stage-'));
		const files = await stageCatalog(stage, cache, candidate, offline);
		report.files = files;
		report.changes = changes(old, candidate.schematics);
		if (files.includes('data/locations.json')) report.locations = candidate.locations;
		const items = Object.values(candidate.schematics).flat();
		const added = report.changes.filter((entry) => entry.added).length;
		console.log(items.length + ' unique schematics | ' + added + ' new | ' +
			(report.changes.length - added) + ' revised | ' + files.length + ' changed files');
		for (const entry of report.changes.slice(0, 8))
			console.log(entry.added ? '+ ' + entry.added.name : '~ ' + entry.after.name);
		console.log('Excluded ' + report.review.unconfirmedPolarWrecks.length +
			' unconfirmed Polar wreck sources. Unmatched CNC records (including common items) are listed for review.');
		if (files.length && mode === 'verify') {
			console.log('Review the report, then run npm run data:apply to apply this snapshot.');
			process.exitCode = 1;
		} else if (files.length) {
			await publish(stage, files);
			report.applied = true;
			console.log('Updated catalog, artwork and index.html.');
		} else console.log('No changes.');
	} catch (err) {
		report.error = err.message;
		throw err;
	} finally {
		await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
		console.log('Report: ' + reportPath);
		if (stage && !report.error) await rm(stage, { recursive: true, force: true });
	}
}

run().catch((err) => {
	console.error('Catalog check failed: ' + err.message);
	process.exitCode = 2;
});
