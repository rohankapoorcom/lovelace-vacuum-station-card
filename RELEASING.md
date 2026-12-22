# Releasing

When a release ships, its numbering, alphas, pruning and the issue comments that follow are set by
the shared playbook in [`.agent/oss/`](.agent/oss/README.md) (`topics/releases.md`,
`topics/alphas.md`, `topics/pruning.md`, `channels/ha.md`). This file holds only the steps specific
to this card.

## Packaging

`.github/workflows/release.yml` builds `vacuum-station-card.js` and attaches it when a GitHub
release is published; its `Delete shipped pre-releases` job then runs
`scripts/prune-prereleases.mjs` (see `GITHUB_TOKEN=$(gh auth token) node scripts/prune-prereleases.mjs --dry-run`).
Check that workflow when changing release packaging. `Validate HACS` fails while a release has no
`vacuum-station-card.js` asset, so check it again once the asset is uploaded.

Use tags on `origin` only. Local tags inherited from the map-card history are not Vacuum Station
Card releases.

## Alpha

1. `scripts/guard origin/main` on the pull request head (the Vitest suite on the recorded fixtures,
   and changed code covered by tests).
2. Check the tag is free (`git ls-remote --tags origin <tag>`), push it by name on the pull request
   head, then `gh release create <tag> -R rohankapoorcom/lovelace-vacuum-station-card --prerelease --latest=false --verify-tag`.
3. Check the uploaded `vacuum-station-card.js` carries the change.

## Stable release

1. **Take stock:** `git log <last origin tag>..origin/main`, open pull requests, open alphas and
   running agent threads. Everything merged since the last origin tag ships. If `origin` has no
   `vX.Y.Z` tag yet, this is the first Vacuum Station Card release.
2. **Security:** `npm audit`, and no secrets in the bundle or the repository.
3. **Tests on the final head:** `scripts/verify --ci --with-e2e` (the visual suite in the CI image,
   WebKit included, and the real-Home-Assistant e2e suite) and `scripts/guard <last origin tag>`.
   On the first release, guard against the branch point instead of a missing tag.
4. **README screenshots:** refresh `docs/media/station-map.png`, `docs/media/station-care.png` and
   `docs/media/station-phone.png` when the release changes something those images show: layout,
   controls, colours, icons, wording or overlays. A change the screenshots never show does not need
   it. When a change might show, refresh them from the commit being released and commit the new
   files to `main`. `npm run check:readme-media` fails while `src/` has changed since the last
   origin release tag and the screenshots have not; when no change shows in the screenshots, pass
   `-- --no-ui-change` and say why in the release hand-off. The first release only needs the three
   screenshots to exist.
5. **Version:** the first stable release is `v1.0.0`. After that, the next minor (`vX.Y+1.0`), as
   the playbook's `ha` channel says. Check the tag is free first: on an existing tag
   `gh release create` publishes that old commit and no release workflow run follows. A stale tag
   in the way is deleted, never skipped around.
6. **`CHANGELOG.md` entry and release notes**, in plain English under `### Added` / `### Fixed`.
7. **Confirm** the uploaded `vacuum-station-card.js` and that `Validate HACS` and the rest of
   `main` CI pass.
