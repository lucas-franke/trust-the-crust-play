// Keeps the last complete copy of every file, so the game starts without internet and a phone does not load
// 40 MB again each time. With internet the server is always asked first whether its file is another one:
// nobody gets stuck on an old version, and nothing here needs a version number.
const SHELF = 'crust-1', PATIENCE = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
	for (const k of await caches.keys()) if (k.startsWith('crust-') && k !== SHELF) await caches.delete(k);
	await self.clients.claim();
})()));

// The same file is called by the same name, whatever stands behind the question mark.
const name = (url) => { const u = new URL(url); return u.origin + u.pathname.replace(/index\.html$/, ''); };
const mark = (r) => (r.headers.get('etag') || r.headers.get('last-modified') || '').replace(/^W\//, '');

async function load(e, shelf, key) {
	const r = await fetch(e.request.url, { cache: 'no-cache' });
	// Half a download never gets on the shelf: put() fails then, and the old copy stays.
	if (r.status === 200 && !r.redirected) e.waitUntil(shelf.put(key, r.clone()).catch(() => {}));
	return r;
}

async function answer(e) {
	const shelf = await caches.open(SHELF), key = name(e.request.url), old = await shelf.match(key);
	if (!old) return load(e, shelf, key);
	try {
		const stop = new AbortController(), t = setTimeout(() => stop.abort(), PATIENCE);
		const now = await fetch(e.request.url, { method: 'HEAD', cache: 'no-store', signal: stop.signal }).finally(() => clearTimeout(t));
		if (!now.ok || mark(now) && mark(now) === mark(old)) return old;
		return await load(e, shelf, key);
	} catch { return old; }
}

self.addEventListener('fetch', (e) => {
	const u = new URL(e.request.url);
	if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
	e.respondWith(answer(e));
});
