import { history, keys, parseProgress } from './progress.js';

const warning = document.querySelector('#warning');
function warn(message) {
	warning.textContent = message;
	warning.hidden = false;
}

export function preference(key, fallback) {
	try {
		const data = JSON.parse(localStorage.getItem(key));
		if (data && typeof data === 'object' && Array.isArray(data) === Array.isArray(fallback))
			return data;
	} catch {
		/* A broken preference must not prevent loading the checklist. */
	}
	return fallback;
}
export function remember(key, data) {
	try {
		localStorage.setItem(key, JSON.stringify(data));
	} catch {
		warn('Browser storage unavailable. Export your progress before leaving.');
	}
}

let lastRaw,
	blocked = false;
function read() {
	try {
		lastRaw = localStorage.getItem(keys.progress);
		const data = lastRaw === null ? {} : parseProgress(lastRaw);
		blocked = false;
		warning.hidden = true;
		return data;
	} catch {
		blocked = true;
		warn(
			'Cannot read the saved checklist. The original is untouched. Changes are temporary. Export before leaving.',
		);
		return {};
	}
}
export let saves = history(read());

export function refresh() {
	saves = history(read());
}

// A background tab must not replace a newer save with its own stale copy.
export function update(action) {
	if (!blocked) {
		try {
			if (localStorage.getItem(keys.progress) !== lastRaw) {
				refresh();
				return 'Progress changed in another tab. Please repeat your last action.';
			}
		} catch {
			blocked = true;
			warn('Browser storage unavailable. Changes are temporary. Export before leaving.');
		}
	}
	action(saves);
	if (!blocked) {
		const raw = JSON.stringify(saves.data);
		try {
			localStorage.setItem(keys.progress, raw);
			lastRaw = raw;
			warning.hidden = true;
		} catch {
			warn('Could not save progress. Export a backup before leaving.');
		}
	}
	return '';
}

export function download() {
	const link = document.createElement('a');
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(saves.data)], { type: 'application/json' }),
	);
	link.href = url;
	link.download = 'dune-awakening-progress.json';
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 10000);
}
