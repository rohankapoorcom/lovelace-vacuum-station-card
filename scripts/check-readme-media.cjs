#!/usr/bin/env node
/*
 * Release gate for the README screenshots.
 *
 * A release that changes something the README images show must refresh
 * `docs/media/station-map.png`, `docs/media/station-care.png` and
 * `docs/media/station-phone.png` (RELEASING.md step 4). This compares the commit
 * being released with the last stable release tag on origin: when anything under
 * `src/` changed and the screenshots did not, it fails and lists the changed files.
 *
 * `--no-ui-change` passes anyway. Use it when no listed change shows in the
 * screenshots, and say why in the release hand-off.
 *
 * The first release has no origin tag yet. In that case the three screenshots
 * only need to exist.
 *
 * Usage: node scripts/check-readme-media.cjs [--no-ui-change] [ref]   (ref defaults to HEAD)
 */
"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const noUiChange = args.includes("--no-ui-change");
const ref = args.find(a => !a.startsWith("--")) || "HEAD";
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const MEDIA = ["docs/media/station-map.png", "docs/media/station-care.png", "docs/media/station-phone.png"];

const missing = MEDIA.filter(file => !fs.existsSync(path.join(root, file)));
if (missing.length) {
    console.error(`check-readme-media: missing ${missing.join(", ")}.`);
    process.exit(1);
}

// Local tags can include inherited map-card ones, so the last release is the newest
// Vacuum Station Card tag on origin that the released commit contains.
const isAncestor = tag => {
    try {
        execFileSync("git", ["merge-base", "--is-ancestor", tag, ref], { cwd: root, stdio: "ignore" });
        return true;
    } catch {
        return false;
    }
};
const lastTag = git("ls-remote", "--tags", "--refs", "origin", "v*")
    .split("\n")
    .map(line => line.split("refs/tags/")[1])
    .filter(t => /^v\d+\.\d+\.\d+$/.test(t || ""))
    .sort((a, b) => b.slice(1).localeCompare(a.slice(1), undefined, { numeric: true }))
    .find(t => {
        try {
            git("fetch", "-q", "origin", `refs/tags/${t}:refs/tags/${t}`);
        } catch {}
        return isAncestor(t);
    });
if (!lastTag) {
    console.log(
        `check-readme-media: no release tag on origin is an ancestor of ${ref}; first release only needs the README screenshots to exist.`,
    );
    process.exit(0);
}

const changed = (...paths) =>
    git("diff", "--name-only", `${lastTag}..${ref}`, "--", ...paths)
        .split("\n")
        .filter(Boolean);
const ui = changed("src");
const media = changed(...MEDIA);

if (!ui.length) {
    console.log(`check-readme-media: nothing under src/ changed since ${lastTag}; no screenshot refresh needed.`);
} else if (media.length === MEDIA.length) {
    console.log(`check-readme-media: src/ changed since ${lastTag} and the README screenshots were refreshed.`);
} else if (noUiChange) {
    console.log(
        `check-readme-media: --no-ui-change given; ${ui.length} src/ file(s) changed since ${lastTag} without new screenshots. State why in the release hand-off.`,
    );
} else {
    console.error(`check-readme-media: ${ui.length} file(s) under src/ changed since ${lastTag}:`);
    for (const file of ui) console.error("  " + file);
    console.error(
        media.length
            ? `but only ${media.join(", ")} ${media.length === 1 ? "was" : "were"} updated; refresh all three screenshots.`
            : "but the README screenshots were not refreshed.",
    );
    console.error("Refresh docs/media/station-map.png, station-care.png and station-phone.png,");
    console.error("or pass --no-ui-change if none of these changes shows in the screenshots.");
    process.exit(1);
}
