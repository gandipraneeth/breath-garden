/* Breath Garden service worker — offline app shell.
   Navigations are network-first so updates arrive immediately;
   static assets use stale-while-revalidate. No external requests.
   CACHE_VERSION is stamped from a content hash of the app files by
   scripts/stamp-sw.mjs — run it after changing any app file. */
'use strict';

var CACHE_VERSION = '4df924789cfd';
var CACHE_NAME = 'breath-garden-' + CACHE_VERSION;
var MAX_CACHE_ENTRIES = 40;
var APP_SHELL = [
  'index.html',
  'styles.css?v=' + CACHE_VERSION,
  'app.js?v=' + CACHE_VERSION,
  'core.js?v=' + CACHE_VERSION,
  'manifest.webmanifest',
  'privacy.html',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // Add files one by one so a single missing asset cannot
      // abort the whole offline install.
      return Promise.all(APP_SHELL.map(function (path) {
        return cache.add(path).catch(function () { /* keep installing */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return key === CACHE_NAME ? null : caches.delete(key);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

// Keep the cache bounded: drop the oldest entries past the cap.
function trimCache(cache) {
  return cache.keys().then(function (keys) {
    if (keys.length <= MAX_CACHE_ENTRIES) return null;
    return Promise.all(keys.slice(0, keys.length - MAX_CACHE_ENTRIES).map(function (key) {
      return cache.delete(key);
    }));
  }).catch(function () { return null; });
}

function putInCache(request, response) {
  if (!response || !response.ok) return Promise.resolve();
  var copy = response.clone();
  return caches.open(CACHE_NAME).then(function (cache) {
    return cache.put(request, copy).then(function () { return trimCache(cache); });
  }).catch(function () { return null; });
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never proxy external requests

  if (request.mode === 'navigate') {
    // Network-first for pages: fresh HTML (and therefore fresh asset
    // URLs) whenever online, cached shell when offline.
    event.respondWith(
      fetch(request).then(function (response) {
        var forShell = response.clone();
        event.waitUntil(Promise.all([
          putInCache(request, response),
          putInCache('index.html', forShell)
        ]));
        return response;
      }).catch(function () {
        return caches.match('index.html');
      })
    );
    return;
  }

  // Versioned assets match exactly, so fresh HTML can never pair
  // with stale CSS/JS. Unversioned requests keep stale-while-
  // revalidate. Offline falls back to any cached copy.
  var versioned = url.search.indexOf('v=') !== -1;
  event.respondWith(
    caches.match(request, { ignoreSearch: !versioned }).then(function (cached) {
      var network = fetch(request).then(function (response) {
        event.waitUntil(putInCache(request, response));
        return response;
      });
      if (cached) {
        network.catch(function () { /* offline: cached copy already served */ });
        return cached;
      }
      return network.catch(function () {
        return caches.match(request, { ignoreSearch: true }).then(function (fallback) {
          return fallback || Response.error();
        });
      });
    })
  );
});
