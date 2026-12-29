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
	const [key, alias] = item.keys;
	return data[key] ?? (alias && data[alias]) ?? false;
}
export function mark(data, item, value) {
	const [key, alias] = item.keys;
	data[key] = value;
	// Mirror the interim spelling on export if the save used it. A shared
	// Wayfinder flag is read only as fallback until each tier has its own flag.
	if (alias === 'double-sealed stilltent' && alias in data) data[alias] = value;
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
	let current = initial;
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
			current = next;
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

export function matchesType(item, filters) {
	const { main, sub } = filters;
	if (!Object.values(main).some(Boolean)) return true;
	if (!main[item.type]) return false;
	const prefix = item.type + ':';
	return !!sub[prefix + item.sub] || !Object.keys(sub).some((k) => sub[k] && k.startsWith(prefix));
}
