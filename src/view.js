import { ic } from './icons.js';

export const esc = (s) =>
	String(s)
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

export function mapLink(site, content, cls = '') {
	const label = esc(site.name);
	return site.url
		? `<a class="${cls}" href="${esc(site.url)}" target="_blank" rel="noopener noreferrer" title="View ${label} on map" aria-label="Open map for ${label} in a new tab">${content}</a>`
		: `<span class="${cls}">${content}</span>`;
}

function art(item, defer = false) {
	const icon = item.photo
		? `<img ${defer ? 'data-src' : 'src'}="assets/items/${item.photo}.webp" alt="" width="208" height="208" loading="lazy" decoding="async">`
		: ic(item.type, 42);
	return `<span class="art">${icon}</span>`;
}

function check(item, done, detail = false) {
	return `<button class="check" data-check="${item.id}" aria-pressed="${done}" aria-label="Collected, ${esc(item.name)}, ${esc(item.tier)}"><span class="tick">${ic('check', 15)}</span>${detail ? '<span id="label">' + (done ? 'Collected' : 'Mark collected') + '</span>' : ''}</button>`;
}

export function card(item, active, done, defer) {
	const { sources, id } = item;
	const site = active.id === -1 ? (sources.find((s) => s.site.url) || sources[0])?.site : active;
	const info = site?.url
		? mapLink(site, ic('pin', 13) + '<b>' + esc(site.name) + '</b>' + ic('external', 12))
		: `<span><b>${esc(site?.name || 'Location unknown')}</b></span>`;
	return `<article class="entry">
 <button class="open" data-open="${id}" aria-label="Details for ${esc(item.name)}, ${esc(item.tier)}">
 <span class="plate"><span class="mini">${esc(item.type)} · ${esc(item.tier)}</span>${art(item, defer)}</span>
 <span class="name">${esc(item.name)}</span></button>
 ${check(item, done)}
 <div class="where">${info}${sources.length > 1 ? `<button data-open="${id}" aria-label="Show all ${sources.length} sources for ${esc(item.name)}">+${sources.length - 1} ${ic('next', 12)}</button>` : ''}</div></article>`;
}

export function detail(item, done) {
	const locations = item.sources
		.map(({ site, note }) => {
			const icon = site.icon
				? `<img src="images/${esc(site.icon)}" alt="${esc(site.kind)}" width="20" height="20" loading="lazy" decoding="async">`
				: ic('pin');
			const label = `<span><b>${esc(site.name)}</b>${note ? ' · ' + esc(note) : ''}${site.region ? `<br><small>${esc(site.region)}</small>` : ''}</span>`;
			return mapLink(
				site,
				icon + label + (site.url ? ' <span class="end">' + ic('external') + '</span>' : ''),
				'loc',
			);
		})
		.join('');
	const link = item.url
		? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${new URL(item.url).hostname === 'cncgaming.online' ? 'CNC Gaming' : 'Dune Gaming Tools'} ${ic('external', 15)}</a>`
		: '';
	return `<div class="top"><span class="mini">${[item.tier, item.type, item.sub].filter(Boolean).map(esc).join(' · ')}</span><button data-close aria-label="Close">${ic('close', 20)}</button></div>
 ${art(item, false)}<h2 id="item-name">${esc(item.name)}</h2>${item.addedIn ? esc(item.addedIn) + ' · ' : ''}${link}
 <h3 class="mini">Sources</h3>${locations || '<div class="loc">Location unknown</div>'}${check(item, done, true)}`;
}

export function pager(page, total, limit, group) {
	const pages = Math.ceil(total / limit);
	return `<div class="pager"><span aria-live="polite">${page * limit + 1}–${Math.min(total, (page + 1) * limit)} of ${total} schematics</span>
 ${pages > 1 ? `<div><button aria-label="Previous ${group} page" data-page="${page - 1}" ${page ? '' : 'disabled'}>${ic('prev')}</button>${page + 1} / ${pages}<button aria-label="Next ${group} page" data-page="${page + 1}" ${page + 1 >= pages ? 'disabled' : ''}>${ic('next')}</button></div>` : ''}</div>`;
}

export function siteRow(site) {
	return `<div class="loc-row">
 <button data-site="${site.id}">${esc(site.name)}<small>${site.id === -1 ? '' : esc(site.region)}<span></span></small></button>
 ${site.url ? mapLink(site, ic('external', 15)) : ''}</div>`;
}

export function options(types, { main, sub }) {
	return [...types]
		.sort()
		.map(
			([type, subs]) => `<div class="option">
 <label><input type="checkbox" data-main="${esc(type)}" ${main[type] ? 'checked' : ''}>${esc(type)}</label>
 <div class="subs" ${main[type] ? '' : 'hidden'}>${[...subs]
		.sort()
		.map((name) => {
			const key = type + ':' + name;
			return `<label><input type="checkbox" data-sub="${esc(key)}" ${sub[key] ? 'checked' : ''}>${esc(name)}</label>`;
		})
		.join('')}</div></div>`,
		)
		.join('');
}
