/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "a8c21a3fa47032ba761241b0091a4352"
  }, {
    "url": "pwa-512x512.png",
    "revision": "dc2553d3ca428c796a349f74558e64e6"
  }, {
    "url": "pwa-192x192.png",
    "revision": "33fc77c467873170ee1f55364f37c883"
  }, {
    "url": "index.html",
    "revision": "b516a62a6b40f68ab63a9705e01935cc"
  }, {
    "url": "icon.svg",
    "revision": "5932bb66deec6e56431a89d66e133854"
  }, {
    "url": "icon-maskable.svg",
    "revision": "0eb59805c03b3e38ccc9f4348880284f"
  }, {
    "url": "banana-rancia.png",
    "revision": "7d51919f53c887865ababf414dd9c9d8"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7d6d3bb57c6cdda014544a61653cb9a7"
  }, {
    "url": "assets/index-T6DLsRkN.css",
    "revision": null
  }, {
    "url": "assets/index-DLIAnvwG.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7d6d3bb57c6cdda014544a61653cb9a7"
  }, {
    "url": "banana-rancia.png",
    "revision": "7d51919f53c887865ababf414dd9c9d8"
  }, {
    "url": "icon-maskable.svg",
    "revision": "0eb59805c03b3e38ccc9f4348880284f"
  }, {
    "url": "icon.svg",
    "revision": "5932bb66deec6e56431a89d66e133854"
  }, {
    "url": "pwa-192x192.png",
    "revision": "33fc77c467873170ee1f55364f37c883"
  }, {
    "url": "pwa-512x512.png",
    "revision": "dc2553d3ca428c796a349f74558e64e6"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a8c21a3fa47032ba761241b0091a4352"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3848a9962c9f16a90c6d9fa4244de11e"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/__\/auth/, /\/assets\//, /\.[a-zA-Z0-9]+$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
