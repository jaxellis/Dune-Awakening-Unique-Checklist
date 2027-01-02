// The published v1 format is also the portable JSON format. Never use array
// indices as save IDs, and retain unknown keys when editing a collection.
export const keys = {
	progress: 'dune-awakening-checklist-v1',
	filters: 'dune-awakening-checklist-filters-v1',
	settings: 'dune-awakening-checklist-settings-v1',
	collapsed: 'dune-awakening-checklist-collapsed-v1',
};

// Keep the keys written by pre-Blood and Ice versions after name corrections.
const originalKeys = new Map([
	['bene gesserit light armor set', 'bene gesserit armor set'],
	['swordmaster light armor set', 'swordmaster heavy armor set'],
	['young sparky mk5', 'young sparky'],
]);

export function saveKeys(tier, name) {
	const key = name.trim().toLowerCase();
	if (key === 'double-sealed stilltent') return ['double-sealed_stilltent', key];
	if (key === 'wayfinder helm') return [tier.toLowerCase() + ':' + key, key];
	if (key.startsWith('saturnine stillsuit ')) return [key.replace('saturnine', 'saturine')];
	return [originalKeys.get(key) ?? key];
}

export function isChecked(data, item) {
	for (const key of item.keys)
		if (Object.hasOwn(data, key)) return data[key] === true;
	return false;
}
export function mark(data, item, value) {
	const [key, alias] = item.keys;
	if (typeof value !== 'boolean') throw TypeError('Expected a boolean check state');
	// Even "__proto__" is an ordinary JSON key.
	Object.defineProperty(data, key, { value, enumerable: true, configurable: true, writable: true });
	// Mirror the interim spelling on export if the save used it. A shared
	// Wayfinder flag is read only as fallback until each tier has its own flag.
	if (alias === 'double-sealed stilltent' && Object.hasOwn(data, alias)) data[alias] = value;
}
export function parseProgress(raw) {
	const data = JSON.parse(raw);
	if (
		!data ||
		typeof data !== 'object' ||
		Array.isArray(data) ||
		Object.values(data).some((v) => typeof v !== 'boolean')
	)
		throw new Error('Expected a progress file with true/false values.');
	return data;
}

export function history(initial) {
	// Progress is a flat map of booleans, so a shallow frozen copy is a snapshot.
	const snapshot = (data) => Object.freeze({ ...data });
	let current = snapshot(initial);
	const past = [],
		future = [];
	return {
		get data() {
			return current;
		},
		get canUndo() {
			return past.length > 0;
		},
		get canRedo() {
			return future.length > 0;
		},
		commit(next) {
			past.push(current);
			if (past.length > 20) past.shift();
			future.length = 0;
			current = snapshot(next);
		},
		undo() {
			if (past.length) {
				future.push(current);
				current = past.pop();
			}
		},
		redo() {
			if (future.length) {
				past.push(current);
				current = future.pop();
			}
		},
	};
}

export function restoreFilters(types, stored) {
	const main = Object.create(null), sub = Object.create(null);
	for (const [type, names] of types) {
		if (stored.main?.[type] !== true) continue;
		main[type] = true;
		for (const name of names) {
			const key = type + ':' + name;
			if (stored.sub?.[key] === true) sub[key] = true;
		}
	}
	return { main, sub };
}

export function matchesType(item, filters) {
	const { main, sub } = filters;
	if (!Object.values(main).some(Boolean)) return true;
	if (!Object.hasOwn(main, item.type) || !main[item.type]) return false;
	const prefix = item.type + ':';
	return !!sub[prefix + item.sub] || !Object.keys(sub).some((k) => sub[k] && k.startsWith(prefix));
}
