import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { keys } from '../src/progress.js';

const base = '/Dune-Awakening-Unique-Checklist/';
const failures = [];
const server = createServer(async (req, res) => {
	const file = req.url === base ? 'index.html' : req.url.slice(base.length);
	if (
		!req.url.startsWith(base) ||
		!/^(index\.html|assets\/(items\/)?[a-z0-9]+\.webp|images\/[a-z0-9]+\.png)$/.test(file)
	) {
		res.writeHead(404).end();
		return;
	}
	try {
		const body = await readFile(file);
		res.setHeader(
			'Content-Type',
			file === 'index.html'
				? 'text/html; charset=utf-8'
				: file.endsWith('.png')
					? 'image/png'
					: 'image/webp',
		);
		res.end(body);
	} catch {
		res.writeHead(404).end();
	}
});

const browser = await chromium.launch();
try {
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const url = `http://127.0.0.1:${server.address().port}${base}`;
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	page.on('pageerror', (e) => failures.push(e.message));
	page.on('response', (res) => {
		if (!res.ok()) failures.push(res.url());
	});
	page.on('dialog', (dialog) => dialog.accept());
	page.setDefaultTimeout(3500);
	const q = (s) => page.locator(s);
	const settled = () => q('#collection[aria-busy=true]').waitFor({ state: 'detached' });
	const click = async (s) => {
		await q(s).first().click();
		await settled();
	};
	const count = async (n) => assert.equal(await q('#count').textContent(), String(n));
	const saved = () => page.evaluate((k) => localStorage.getItem(k), keys.progress);
	const seed = (values) =>
		page.evaluate((data) => {
			localStorage.clear();
			for (const [key, val] of Object.entries(data)) localStorage.setItem(key, val);
		}, values);
	await page.goto(url, { waitUntil: 'networkidle' });
	await count(0);
	assert.equal(await saved(), null);
	await page.waitForFunction(() =>
		['.scene', '.entry img'].every((s) => document.querySelector(s)?.naturalWidth),
	);
	const metrics = await page.evaluate(() => {
		const resources = performance.getEntriesByType('resource');
		return {
			requests: resources.length + 1,
			bytes: resources.reduce(
				(s, r) => s + r.encodedBodySize,
				performance.getEntriesByType('navigation')[0].encodedBodySize,
			),
			cards: document.querySelectorAll('.entry').length,
		};
	});
	console.log('Cold local load at 1280 x 900', metrics);
	const total = Number(await q('#total').textContent());
	assert.equal(metrics.cards, total);
	assert.equal(await q('[data-page], .pager').count(), 0);
	assert.ok(metrics.requests <= 16 && metrics.bytes < 300000);
	assert.equal(await q('link[rel=preload][as=image]').count(), 0);
	assert.equal(await q('img:not([loading=lazy])').count(), 0);
	assert.ok(await q('.scene').evaluate((image) => image.naturalWidth > 0));
	// Even the last card is mounted, but its thumbnail should wait until we scroll.
	const deferred = q('.entry img').last();
	assert.ok(
		await deferred.evaluate((image) => {
			const url = new URL(image.dataset.src, document.baseURI);
			return !image.src && image.dataset.src && !performance.getEntriesByName(url.href).length;
		}),
	);
	const checkSidebar = async () => {
		const bounds = await q('#sidebar').boundingBox();
		// Browser scroll offsets round to whole pixels, while rows have fractional heights.
		assert.ok(Math.abs(bounds.y + bounds.height - page.viewportSize().height) < 1);
	};
	await checkSidebar();
	assert.ok((await q('nav [data-site]:visible').count()) > 8);
	assert.equal(await q('[data-sites]').count(), 0);
	const end = await q('nav').evaluate((list) => {
		list.scrollTop = list.scrollHeight;
		return list.scrollTop;
	});
	assert.ok(end > 0);
	await click('.check');
	assert.equal(await q('nav').evaluate((list) => list.scrollTop), end);
	await click('#undo');
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
	await checkSidebar();
	await page.waitForFunction((image) => image.naturalWidth > 0, await deferred.elementHandle());
	await q('.entry .open').last().click();
	assert.equal(await q('#item-name').textContent(), await q('.entry .name').last().textContent());
	await page.keyboard.press('Escape');
	await page.evaluate(() => window.scrollTo(0, 0));
	await q('[data-group="Steel"] .entry').first().scrollIntoViewIfNeeded();
	await page.waitForFunction(
		() => document.querySelector('[data-group="Steel"] img')?.naturalWidth > 0,
	);

	// Resizing should reflow the same cards, including on phones and ultrawide displays.
	const firstCard = await q('.entry').first().elementHandle();
	const plastanium = await q('[data-group="Plastanium"] .entry').count();
	assert.ok(plastanium > 30);
	for (const [width, height, minColumns] of [
		[390, 844, 2],
		[1440, 900, 4],
		[1920, 1080, 5],
		[2560, 1440, 7],
		[3440, 1440, 9],
		[3840, 2160, 10],
	]) {
		await page.setViewportSize({ width, height });
		const layout = await page.evaluate(() => {
			const grid = document.querySelector('.results');
			return {
				columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
				right: grid.getBoundingClientRect().right,
				overflow: document.documentElement.scrollWidth > innerWidth,
				cards: document.querySelectorAll('.entry').length,
			};
		});
		assert.ok(layout.columns >= minColumns, 'too few columns at ' + width);
		assert.ok(width - layout.right <= 64 && !layout.overflow, 'grid width at ' + width);
		assert.equal(layout.cards, total);
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
		assert.ok(
			await deferred.evaluate((image) => image.closest('.entry').getBoundingClientRect().bottom <= innerHeight),
		);
	}
	assert.ok(await firstCard.evaluate((card) => card.isConnected));
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.evaluate(() => window.scrollTo(0, 0));
	await q('#search').fill('Blood and Ice');
	assert.equal(await q('.entry').count(), 135);
	assert.equal(await q('#matches').textContent(), '135 matches');
	await q('#search').fill('The Specialist');
	await click('.open');
	assert.equal(await q('#detail a.loc[href*="gamesomg.com"]').count(), 3);
	await q('#detail .art img').evaluate((image) => image.decode());
	await page.keyboard.press('Escape');
	await q('#search').fill('Hannivar’s Insulated Stillsuit Mask');
	assert.equal(await q('.entry').count(), 1);
	await click('.open');
	assert.match(await q('#detail').textContent(), /Xingow/);
	await page.keyboard.press('Escape');
	await q('#search').fill('');
	assert.equal(await q('.entry').count(), total);
	assert.ok(await firstCard.evaluate((card) => card === document.querySelector('.entry')));
	await q('#tier').selectOption('Plastanium');
	assert.equal(await q('.entry').count(), plastanium);
	await click('#missing');
	await click('.check');
	assert.equal(await q('.entry').count(), plastanium - 1);
	await click('#undo');
	assert.equal(await q('.entry').count(), plastanium);
	const old = JSON.stringify({
		"aren's boots": true,
		'double-sealed_stilltent': true,
		'unknown item': true,
	});
	await seed({
		[keys.progress]: old,
		[keys.filters]: JSON.stringify({ main: { Armor: true }, sub: { 'Armor:Light': true } }),
		[keys.collapsed]: '["Copper"]',
		[keys.settings]: '{"hideChecked":true}',
	});
	await page.reload();
	await count(2);
	assert.equal(await saved(), old);
	assert.equal(await q('#missing').isChecked(), true);
	assert.equal(await q('[data-collapse=Copper]').getAttribute('aria-expanded'), 'false');
	await click('#type');
	assert.ok(await q('[data-sub="Armor:Light"]').isChecked());
	await click('#reset-types');
	await page.keyboard.press('Escape');
	await click('#missing');
	await click('[data-collapse=Copper]');
	assert.equal(await q('.check').first().getAttribute('aria-pressed'), 'true');
	await click('.check');
	await count(1);
	assert.equal(JSON.parse(await saved())['unknown item'], true);
	await page.keyboard.press('Control+z');
	await settled();
	await count(2);
	await page.keyboard.press('Control+Shift+z');
	await settled();
	await count(1);
	await click('#undo');
	await q('#search').fill('Stilltent');
	assert.equal(await q('.entry .check[aria-pressed=true]').count(), 1);
	await q('#search').fill('Wayfinder Helm');
	assert.equal(await q('.entry').count(), 2);
	await click('.check');
	await page.reload();
	await count(3);
	await q('#search').fill('Wayfinder Helm');
	assert.equal(await q('.entry .check[aria-pressed=true]').count(), 1);
	await q('#search').fill('');
	await click('[data-dialog=settings]');
	const pending = page.waitForEvent('download');
	await click('#export');
	const backup = await readFile(await (await pending).path(), 'utf8');
	assert.equal(backup, await saved());
	for (const [action, n] of [
		['check-all', Number(await q('#total').textContent())],
		['uncheck-all', 0],
	]) {
		await click('[data-dialog=settings]');
		await click('#' + action);
		await count(n);
	}
	const upload = async (text) => {
		await click('[data-dialog=settings]');
		await q('#file').setInputFiles({
			name: 'progress.json',
			mimeType: 'application/json',
			buffer: Buffer.from(text),
		});
	};
	await upload(backup);
	await q('#settings').waitFor({ state: 'hidden' });
	await settled();
	await count(3);
	await click('#undo');
	await count(0);
	await click('#redo');
	await count(3);
	const alert = page.waitForEvent('dialog');
	await upload('{"invalid":[] }');
	await alert;
	assert.equal(await saved(), backup);
	await page.keyboard.press('Escape');
	await click('[data-dialog=settings]');
	await click('#clear');
	await count(0);
	await click('#undo');
	await count(3);

	await click('#rank');
	assert.match(await q('nav').textContent(), /missing/);
	await q('#location-search').fill('stepstone');
	await click('nav button:not([data-site="-1"]):visible');
	assert.match(await q('.info a').getAttribute('href'), /locationIds=461292$/);
	assert.equal(await q('.entry').count(), 7);
	await click('.where button');
	assert.ok((await q('#detail a.loc').count()) > 1);
	assert.ok(await q('#detail a[href^="https://dune.gaming.tools/items/"]').count());
	assert.equal(await q('#detail img:not([loading=lazy])').count(), 0);
	await q('#detail .art img').evaluate((image) => image.decode());
	await q('#detail .loc img').first().evaluate((image) => image.decode());
	await click('#detail .check');
	await count(4);
	await page.keyboard.press('Escape');
	await q('#tier').selectOption('Steel');
	assert.ok((await q('.entry').count()) > 0);
	await click('#missing');
	assert.equal(await q('.entry .check[aria-pressed=true]').count(), 0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	for (const width of [1024, 736, 720, 571, 390, 320]) {
		await page.setViewportSize({ width, height: 800 });
		assert.ok(
			await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
			'overflow at ' + width,
		);
	}
	await click('.mobile');
	await q('#location-search').fill('');
	assert.ok(await q('nav').evaluate((list) => list.scrollHeight > list.clientHeight));
	await q('#location-search').fill('Arctus');
	await click('nav button:not([data-site="-1"]):visible');
	assert.equal(await q('h1').textContent(), 'Arctus Cavern');
	await page.waitForFunction(() => document.getAnimations().length === 0);
	await click('#missing');
	assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
	// Edits from a second tab should invalidate undo snapshots in this tab.
	const other = await context.newPage();
	await other.goto(url);
	await other.locator('#search').fill("Aren's Mask");
	await other.locator('.check').click();
	await page.waitForFunction(() => document.querySelector('#count').textContent === '5');
	assert.ok(await q('#undo').isDisabled());
	await other.close();

	// Stale preferences must not silently hide every result.
	await page.setViewportSize({ width: 1280, height: 900 });
	await seed({
		[keys.settings]: '{"hideChecked":"false"}',
		[keys.filters]: '{"main":{"Retired":true,"Armor":"false"},"sub":{"Armor:Lost":true}}',
	});
	await page.reload();
	assert.equal(await q('.entry').count(), total);
	assert.equal(await q('#missing').isChecked(), false);
	await q('#location-search').fill('Miner’s Watch');
	assert.equal(await q('nav button:not([data-site="-1"]):visible').count(), 1);

	// Queue two edits in the same turn. Neither may overwrite the other.
	await page.evaluate(() => {
		const buttons = document.querySelectorAll('.entry .check');
		buttons[0].click();
		buttons[1].click();
	});
	await settled();
	await count(2);
	assert.equal(Object.values(JSON.parse(await saved())).filter(Boolean).length, 2);
	await click('[data-dialog=settings]');
	await click('#check-all');
	await click('.check');
	assert.equal(await q('#percentage').textContent(), '99%');

	// Hold the writer lock and replace storage before the queued action runs.
	const replacement = JSON.stringify({ "aren's boots": true });
	await page.evaluate(([key, raw]) => navigator.locks.request(key, () => {
		document.querySelector('.entry .check').click();
		localStorage.setItem(key, raw);
	}), [keys.progress, replacement]);
	await settled();
	assert.equal(await saved(), replacement);
	await count(1);
	assert.ok(await q('#undo').isDisabled());

	// A failed write must remain exportable even after a remote update.
	await page.evaluate(() => {
		Storage.prototype.setItem = () => { throw new Error('Quota exceeded'); };
	});
	await click('.check');
	await count(0);
	const writer = await context.newPage();
	await writer.goto(url);
	await writer.evaluate((key) => localStorage.setItem(key, '{}'), keys.progress);
	await q('#warning').filter({ hasText: 'Unsaved changes' }).waitFor();
	await click('#undo');
	await count(1);
	assert.equal(await saved(), '{}');
	await writer.close();
	await page.reload();
	await page.evaluate(() => Object.defineProperty(navigator, 'locks', {
		get() { throw new Error('Locks unavailable'); },
	}));
	await click('.check');
	await count(1);
	assert.equal(JSON.parse(await saved())["aren's boots"], true);
	await seed({ [keys.progress]: '{broken' });
	await page.reload();
	await click('.check');
	assert.ok(await q('#warning').isVisible());
	assert.equal(await saved(), '{broken');
	await page.addInitScript(() =>
		Object.defineProperty(window, 'localStorage', {
			get() {
				throw new Error('Storage unavailable');
			},
		}),
	);
	await page.reload();
	await click('.check');
	await count(1);
	assert.ok(await q('#warning').isVisible());
	assert.deepEqual(failures, []);
	console.log('Browser checks passed');
} finally {
	await browser.close();
	server.close();
}
