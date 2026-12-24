# Home Assistant dashboard URLs for station robot selection

Recorded: 2026-12-24.

Lovelace view URLs are path-based (`/<dashboard>/<view>`). `navigate()` uses `history.pushState` / `replaceState` and fires `location-changed` on `window`; it does not fire `hashchange`. `currentPath()` is the pathname only. View-tab switches rebuild the URL as `` `${prefix}/${path}${location.search}` ``, so the query survives and the hash is dropped. A tile `navigation_path` may include a query or a hash. The card therefore prefers `?robot=` for tiles, still honours `#garage` on view load, and listens for `location-changed` and `popstate` rather than `hashchange`.
