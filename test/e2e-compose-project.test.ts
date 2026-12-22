import { afterEach, describe, expect, it } from "vitest";

// The e2e harness is CommonJS; the release suite resolves the compose project from the environment.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { composeProject } = require("./e2e/support/harness.cjs") as {
    composeProject: () => { name: string | undefined; source: string };
};

const KEYS = ["COMPOSE_PROJECT_NAME", "E2E_CONTAINER", "E2E_HA_PORT", "E2E_HA_URL"] as const;
const saved = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));

afterEach(() => {
    for (const key of KEYS) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
    }
});

describe("e2e compose project", () => {
    it("keeps the default compose project when a child inherits the default container name", () => {
        delete process.env.COMPOSE_PROJECT_NAME;
        delete process.env.E2E_HA_PORT;
        delete process.env.E2E_HA_URL;
        process.env.E2E_CONTAINER = "xvmc-e2e-ha";
        expect(composeProject()).toEqual({ name: undefined, source: "compose default" });
    });

    it("names its own project for a renamed container", () => {
        delete process.env.COMPOSE_PROJECT_NAME;
        delete process.env.E2E_HA_PORT;
        delete process.env.E2E_HA_URL;
        process.env.E2E_CONTAINER = "xvmc-e2e-harness";
        expect(composeProject()).toEqual({ name: "xvmc-e2e-harness", source: "E2E_CONTAINER" });
    });
});
