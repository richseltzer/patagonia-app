// Saves the app itself for offline use. Change the version number whenever you edit any app file.
const CACHE = 'trip-v1';
const FILES = ['./','index.html','style.css','app.js','manifest.webmanifest','icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n!==CACHE).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r => r || fetch(e.request))));
