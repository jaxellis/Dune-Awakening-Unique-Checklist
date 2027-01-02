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
		if (!blocked && !dirty) warn('Browser storage unavailable. Export your progress before leaving.');
	}
}

let lastRaw,
	dirty = false,
	blocked = false;
export let saves = history({});

export function refresh() {
	if (dirty) {
		warn('Unsaved changes in this tab. Export before reloading to see the other save.');
		return;
	}
	try {
		const raw = localStorage.getItem(keys.progress);
		if (!blocked && raw === lastRaw) return;
		saves = history(raw === null ? {} : parseProgress(raw));
		lastRaw = raw;
		blocked = false;
		warning.hidden = true;
	} catch {
		blocked = true;
		warn(
			'Cannot read the saved checklist. The original is untouched. Changes are temporary. Export before leaving.',
		);
	}
}
refresh();

function apply(action) {
	if (!blocked) {
		try {
			if (localStorage.getItem(keys.progress) !== lastRaw) {
				if (!dirty) {
					refresh();
					return 'Progress changed in another tab. Please repeat your last action.';
				}
				blocked = true;
				warn('Another tab saved changes. Your edits here are temporary. Export before reloading.');
			}
		} catch {
			blocked = true;
			warn('Browser storage unavailable. Changes are temporary. Export before leaving.');
		}
	}
	if (action(saves) === false) return '';
	dirty = true;
	if (!blocked) {
		const raw = JSON.stringify(saves.data);
		try {
			localStorage.setItem(keys.progress, raw);
			lastRaw = raw;
			dirty = false;
			warning.hidden = true;
		} catch {
			warn('Could not save progress. Export a backup before leaving.');
		}
	}
	return '';
}

// Hold the lock across both comparison and write. A storage event can
// replace the history while waiting, invalidating even undo/redo actions.
export async function update(action) {
	const expected = saves;
	let started = false;
	const run = () => {
		started = true;
		if (expected !== saves) return 'Progress changed in another tab. Please repeat your last action.';
		return apply(action);
	};
	try {
		const locks = navigator.locks;
		return locks ? await locks.request(keys.progress, run) : run();
	} catch (err) {
		if (started) throw err;
		// Some private contexts expose the API but deny lock requests.
		return run();
	}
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
