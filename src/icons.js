const icons = {
	external: 'M7 17 18 6M7 6h11v11',
	settings:
		'M4 7h5m4 0h7M4 17h9m4 0h3M13 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m4 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
	search: 'M20 20l-5-5M17 10.5A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0',
	pin: 'M19.6 10c0 5.5-7.6 12-7.6 12S4.4 15.5 4.4 10a7.6 7.6 0 1 1 15.2 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
	map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
	undo: 'M3 10h11a6 6 0 0 1 0 12h-4M8 5l-5 5 5 5',
	redo: 'M21 10H10a6 6 0 0 0 0 12h4M16 5l5 5-5 5',
	next: 'm9 6 6 6-6 6',
	prev: 'm15 6-6 6 6 6',
	down: 'm6 9 6 6 6-6',
	close: 'm6 6 12 12M6 18 18 6',
	check: 'm5 12 5 5L20 6',
	Armor: 'M12 2c3 2 6 3 9 3-1 10-1 12-9 17C4 17 4 15 3 5c3 0 6-1 9-3zM12 7v10',
	Weapon: 'm4 21 5-5m-4-4 7 7m-4-5L17 3l5-1-1 5-11 9m-7 3 2 3',
	Tool: 'm10 9-7 8a2.8 2.8 0 0 0 4 4l8-8a6 6 0 0 0 7-8l-5 5-3-3 5-5a6 6 0 0 0-9 7',
	Vehicle: 'M3 17h18V9l-4-5H7L3 9v8Zm0-8h18M6 12v1m12-1v1M5 18v2m14-2v2',
	Other: 'm12 2 9 5v10l-9 5-9-5V7l9-5m-9 5 9 5 9-5m-9 5v10',
};
export function ic(n, w = 16) {
	return `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[n]}"/></svg>`;
}
