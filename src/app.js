import { ic } from './icons.js';
import { loadCatalog } from './catalog.js';
import { keys, isChecked, mark, parseProgress, matchesType } from './progress.js';
import { saves, preference, remember, update, refresh, download } from './storage.js';
import { esc, mapLink, card, detail, pager, siteRow, options } from './view.js';

const $ = (s) => document.querySelector(s);
const { items, tiers, types, sites, all } = loadCatalog(JSON.parse($('#catalog').textContent));
$('#catalog').remove();
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = ic(el.dataset.icon, 17);
for (const tier of tiers.keys()) $('#tier').add(new Option(tier, tier));

const preferences = preference(keys.settings, {});
const stored = preference(keys.filters, {});
const filters = { main: { ...stored.main }, sub: { ...stored.sub } };
const collapsed = new Set(preference(keys.collapsed, []));
const narrow = matchMedia('(max-width:570px)');
const pages = new Map();
const checked = (item) => isChecked(saves.data, item);
const count = (list) => list.reduce((total, item) => total + Number(checked(item)), 0);
let active = all,
	ranked = false,
	timer;
$('#missing').checked = !!preferences.hideChecked;
$('#total').textContent = items.length;
$('#options').innerHTML = options(types, filters);

function notify(message) {
	if (!message) return;
	const toast = $('#toast');
	toast.textContent = message;
	toast.hidden = false;
	clearTimeout(timer);
	timer = setTimeout(() => (toast.hidden = true), 2100);
}

function renderHero() {
	$('#region').innerHTML = ic('pin', 14) + esc(active.region || 'Arrakis');
	$('h1').classList.toggle('long', active.name.length > 23);
	$('h1').innerHTML = active === all ? 'Unique Schematics' : mapLink(active, esc(active.name));
	$('.info').innerHTML =
		(active.url ? mapLink(active, ic('map', 14) + 'View on map' + ic('external', 13)) : '') +
		`<span><b id="local-count"></b> / ${active.items.length} collected</span>`;
	$('#mobile-site').textContent = active.name;
}

function totals() {
	const n = count(items),
		p = Math.round((n / items.length) * 100);
	$('#count').textContent = n;
	$('#percentage').textContent = p + '%';
	$('.track i').style.transform = `scaleX(${n / items.length})`;
	$('#local-count').textContent = active === all ? n : count(active.items);
	$('#undo').disabled = !saves.canUndo;
	$('#redo').disabled = !saves.canRedo;
	for (const badge of document.querySelectorAll('[data-count]')) {
		badge.textContent = count(tiers.get(badge.dataset.count));
	}
}

// Show map pins first. The ranked view includes every remaining drop source,
// even missions and camps without pins, as in the original farming list.
const byName = sites
	.slice()
	.sort((a, b) => Number(!!b.url) - Number(!!a.url) || a.name.localeCompare(b.name));
// Keep rows mounted so progress updates preserve scroll position and keyboard focus.
const siteList = $('#site-list');
siteList.innerHTML = [all, ...byName].map(siteRow).join('');
const siteRows = [...siteList.children].map((row) => {
	const button = row.querySelector('button');
	const site = sites[button.dataset.site] || all;
	return {
		row,
		button,
		site,
		badge: row.querySelector('small span'),
		search: (site.name + ' ' + site.region).toLowerCase(),
		left: 0,
	};
});
function renderSites() {
	const q = $('#location-search').value.trim().toLowerCase();
	let visible = 0;
	for (const entry of siteRows) {
		const { row, button, site, badge, search } = entry;
		const total = site.items.length;
		const n = count(site.items);
		entry.left = total - n;
		const hide = site !== all && (!search.includes(q) || (ranked && !entry.left));
		if (row.hidden !== hide) row.hidden = hide;
		if (hide) continue;
		visible++;
		const label = ranked && site !== all ? `${entry.left} missing` : `${n}/${total}`;
		if (badge.textContent !== label) badge.textContent = label;
		if (button.ariaPressed !== String(site === active)) {
			button.setAttribute('aria-pressed', site === active);
			row.classList.toggle('current', site === active);
		}
	}
	$('nav .empty').hidden = visible > 1;
	const order = ranked ? siteRows.slice(1).sort((a, b) => b.left - a.left) : siteRows.slice(1);
	order.forEach(({ row }, i) => {
		const current = siteList.children[i + 1];
		if (row !== current) siteList.insertBefore(row, current);
	});
}

// Browsers can fetch lazy images several screens ahead. Limit card requests
// to roughly one extra row, even when a tier wraps onto several rows.
const ahead =
	'IntersectionObserver' in window &&
	new IntersectionObserver(
		(entries) => {
			for (const { target, isIntersecting } of entries) {
				if (!isIntersecting) continue;
				ahead.unobserve(target);
				if (!target.isConnected || !target.dataset.src) continue;
				target.src = target.dataset.src;
				target.removeAttribute('data-src');
			}
		},
		{ rootMargin: '220px' },
	);

function renderGroup(section, group, list) {
	if (ahead) {
		for (const image of section.querySelectorAll('img[data-src]')) ahead.unobserve(image);
	}
	const limit = narrow.matches ? 4 : 6;
	const page = Math.min(pages.get(group) || 0, Math.ceil(list.length / limit) - 1);
	pages.set(group, page);
	section.dataset.group = group;
	const closed = group && collapsed.has(group);
	const heading = group
		? `<button class="tier-heading" data-collapse="${group}" aria-expanded="${!closed}">
 ${ic(closed ? 'next' : 'down')} ${group}
 <small><span data-count="${group}">${count(tiers.get(group))}</span> / ${tiers.get(group).length}</small></button>`
		: '';
	section.innerHTML =
		heading +
		(closed
			? ''
			: `<div class="results">${list
					.slice(page * limit, (page + 1) * limit)
					.map((item) => card(item, active, checked(item), !!ahead))
					.join('')}</div>${pager(page, list.length, limit, group || 'results')}`);
	if (ahead) {
		for (const image of section.querySelectorAll('img[data-src]')) ahead.observe(image);
	}
}

let groups = new Map();
function renderItems(reset = true) {
	if (reset) pages.clear();
	const term = $('#search').value.trim().toLowerCase().replaceAll('’', "'"),
		tier = $('#tier').value,
		missing = $('#missing').checked;
	const selected = Object.keys(filters.main).filter((k) => filters.main[k]);
	$('#type span').textContent =
		selected.length > 1 ? selected.length + ' types' : selected[0] || 'All types';
	const grouped = active === all && !tier;
	groups = new Map();
	for (const item of active.items) {
		if (
			(tier && item.tier !== tier) ||
			(missing && checked(item)) ||
			!item.search.includes(term) ||
			!matchesType(item, filters)
		)
			continue;
		const key = grouped ? item.tier : '';
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(item);
	}
	const collection = $('#collection');
	const fragment = document.createDocumentFragment();
	if (ahead) ahead.disconnect();
	for (const [group, list] of groups) {
		const section = document.createElement('section');
		renderGroup(section, group, list);
		fragment.append(section);
	}
	collection.replaceChildren(fragment);
	if (!groups.size)
		collection.innerHTML =
			'<div class="empty">No matching schematics<button id="reset">Clear filters</button></div>';
}

function updateProgress() {
	totals();
	renderSites();
	if ($('#missing').checked) renderItems(false);
	// Leave the grid and its decoded images mounted for ordinary check-offs.
	for (const button of document.querySelectorAll('[data-check]')) {
		const value = checked(items[button.dataset.check]);
		if (button.getAttribute('aria-pressed') !== String(value))
			button.setAttribute('aria-pressed', value);
		if (button.closest('dialog')) $('#label').textContent = value ? 'Collected' : 'Mark collected';
	}
}

function change(action, message) {
	const conflict = update(action);
	updateProgress();
	notify(conflict || message);
}
function commit(data, message) {
	change((h) => h.commit(data), message);
}
function historyAction(redo) {
	if (redo ? saves.canRedo : saves.canUndo)
		change((h) => (redo ? h.redo() : h.undo()), redo ? 'Change redone' : 'Change undone');
}
function bulk(action) {
	const reset = action === 'clear',
		value = action === 'check-all';
	const label = reset
		? 'Reset all progress'
		: value
			? 'Check all schematics'
			: 'Uncheck all schematics';
	if (!confirm(label + '? This includes items hidden by filters.')) return;
	const next = { ...saves.data };
	if (!reset) for (const item of items) mark(next, item, value);
	$('#settings').close();
	commit(reset ? {} : next, 'Progress updated. You can undo this change.');
}

$('#file').onchange = async (e) => {
	const file = e.target.files[0];
	if (!file) return;
	e.target.value = '';
	try {
		const data = parseProgress(await file.text());
		if (
			Object.keys(data).length &&
			!items.some((item) => item.keys.some((key) => Object.hasOwn(data, key)))
		)
			throw Error('No matching keys');
		const total = items.filter((i) => isChecked(data, i)).length;
		if (!confirm(`Replace your progress with ${total} collected schematics from this file?`))
			return;
		$('#settings').close();
		commit(data, 'Progress imported');
	} catch {
		alert(
			'Could not read this progress file. Choose a checklist JSON export. Your current progress is unchanged.',
		);
	}
};

function resetTypes() {
	filters.main = {};
	filters.sub = {};
	$('#options').innerHTML = options(types, filters);
	remember(keys.filters, filters);
}
$('#options').onchange = (e) => {
	const input = e.target,
		{ main, sub } = input.dataset;
	if (main) {
		filters.main[main] = input.checked;
		const subs = input.closest('.option').querySelector('.subs');
		subs.hidden = !input.checked;
		if (!input.checked)
			for (const child of subs.querySelectorAll('input')) {
				child.checked = false;
				delete filters.sub[child.dataset.sub];
			}
	} else if (sub) filters.sub[sub] = input.checked;
	remember(keys.filters, filters);
	renderItems();
};
$('#missing').onchange = () => {
	preferences.hideChecked = $('#missing').checked;
	remember(keys.settings, preferences);
	renderItems();
};
$('#tier').onchange = () => renderItems();
$('#search').oninput = () => renderItems();
$('#location-search').oninput = () => {
	renderSites();
	const selected = !$('#location-search').value && $('#site-list .current:not([hidden])');
	$('nav').scrollTop = selected ? selected.offsetTop - siteList.firstElementChild.offsetHeight : 0;
};
narrow.addEventListener('change', () => renderItems());

const sidebar = $('#sidebar'),
	drawer = $('#mobile-sites');
drawer.onclose = () => $('.split').prepend(sidebar);
matchMedia('(min-width:720px)').addEventListener('change', (e) => {
	if (e.matches) drawer.close();
});
$('#detail').onclose = () => $('#detail').replaceChildren();

document.addEventListener('click', (event) => {
	if (event.target.matches('dialog')) {
		const { left, right, top, bottom } = event.target.getBoundingClientRect();
		if (
			event.clientX < left ||
			event.clientX > right ||
			event.clientY < top ||
			event.clientY > bottom
		)
			event.target.close();
		return;
	}
	const button = event.target.closest('button');
	if (!button) return;
	const a = button.dataset;
	if ('close' in a) return button.closest('dialog').close();
	if (a.dialog) {
		if (a.dialog === 'mobile-sites') drawer.append(sidebar);
		return document.getElementById(a.dialog).showModal();
	}
	if ('open' in a) {
		const item = items[a.open];
		$('#detail').innerHTML = detail(item, checked(item));
		return $('#detail').showModal();
	}
	if ('check' in a) {
		const item = items[a.check],
			next = { ...saves.data },
			value = !checked(item);
		mark(next, item, value);
		return commit(
			next,
			button.closest('dialog') ? '' : (value ? 'Collected ' : 'Unmarked ') + item.name,
		);
	}
	if ('site' in a) {
		drawer.close();
		active = sites[a.site] || all;
		$('#search').value = '';
		renderHero();
		totals();
		renderItems();
		renderSites();
		window.scrollTo(0, 0);
		return;
	}
	if ('page' in a || 'collapse' in a) {
		const section = button.closest('section'),
			group = section.dataset.group;
		const before = section.getBoundingClientRect().top;
		if ('collapse' in a) {
			if (collapsed.has(group)) collapsed.delete(group);
			else collapsed.add(group);
			remember(keys.collapsed, [...collapsed]);
		} else pages.set(group, Number(a.page));
		renderGroup(section, group, groups.get(group));
		if (before < 0) section.scrollIntoView();
		if ('collapse' in a) section.querySelector('button').focus({ preventScroll: true });
		else if (event.detail === 0) section.querySelector('.open')?.focus({ preventScroll: true });
		return;
	}
	switch (button.id) {
		case 'undo':
		case 'redo':
			historyAction(button.id === 'redo');
			break;
		case 'check-all':
		case 'uncheck-all':
		case 'clear':
			bulk(button.id);
			break;
		case 'export':
			download();
			$('#settings').close();
			notify('Progress exported');
			break;
		case 'import':
			$('#file').click();
			break;
		case 'reset':
			$('#search').value = '';
			$('#tier').value = '';
			$('#missing').checked = false;
			preferences.hideChecked = false;
			remember(keys.settings, preferences);
			resetTypes();
			renderItems();
			break;
		case 'reset-types':
			resetTypes();
			renderItems();
			break;
		case 'rank':
			ranked = !ranked;
			button.setAttribute('aria-pressed', ranked);
			renderSites();
			$('nav').scrollTop = 0;
			break;
	}
});

document.addEventListener('keydown', (e) => {
	if (e.key === ' ' && e.target.matches('.open')) {
		e.preventDefault();
		if (!e.repeat) e.target.closest('.entry').querySelector('.check').click();
		return;
	}
	if (
		!(e.ctrlKey || e.metaKey) ||
		e.target.matches('input,textarea,select') ||
		e.target.isContentEditable
	)
		return;
	const key = e.key.toLowerCase();
	if (key === 'z' || key === 'y') {
		e.preventDefault();
		historyAction(key === 'y' || e.shiftKey);
	}
});
window.addEventListener('storage', (e) => {
	if (e.key === keys.progress || e.key === null) {
		refresh();
		updateProgress();
	}
});
renderHero();
renderItems();
totals();
renderSites();
