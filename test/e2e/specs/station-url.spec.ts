import { expect, openDashboard, test, waitForCard } from "./helpers";

/**
 * A Home tile must open one robot on the shared Vacuums view. Home Assistant keeps the query across
 * view tabs and drops the hash; `navigate()` fires `location-changed` rather than `hashchange`.
 */

async function selectedRobot(page: import("@playwright/test").Page): Promise<string> {
    await waitForCard(page, "vacuum-station-card");
    return page.locator("vacuum-station-card .robot-tab.selected").innerText();
}

async function clickButton(page: import("@playwright/test").Page, name: string): Promise<void> {
    await page.getByRole("button", { name, exact: true }).click();
}

test("opens the robot named in the dashboard URL", async ({ loggedIn: page }) => {
    await openDashboard(page, "/e2e-station/vacuum?robot=garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await openDashboard(page, "/e2e-station/vacuum#garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await openDashboard(page, "/e2e-station/vacuum#robot=garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await openDashboard(page, "/e2e-station/vacuum?robot=missing");
    expect(await selectedRobot(page)).toContain("Upstairs");
});

test("a Home tile opens the named robot, including by hash", async ({ loggedIn: page }) => {
    await openDashboard(page, "/e2e-station/home");
    await clickButton(page, "Garage query");
    await page.waitForURL("**/e2e-station/vacuum?robot=garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await openDashboard(page, "/e2e-station/home");
    await clickButton(page, "Garage hash");
    await page.waitForURL("**/e2e-station/vacuum#garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await openDashboard(page, "/e2e-station/home");
    await clickButton(page, "Garage hash param");
    await page.waitForURL("**/e2e-station/vacuum#robot=garage");
    expect(await selectedRobot(page)).toContain("Garage");
});

test("a live query switches robots and a live bare hash does not", async ({ loggedIn: page }) => {
    await openDashboard(page, "/e2e-station/vacuum");
    expect(await selectedRobot(page)).toContain("Upstairs");

    await clickButton(page, "Select garage");
    await expect.poll(async () => selectedRobot(page)).toContain("Garage");

    await clickButton(page, "Select upstairs");
    await expect.poll(async () => selectedRobot(page)).toContain("Upstairs");

    await clickButton(page, "Hash garage");
    expect(await selectedRobot(page)).toContain("Upstairs");

    await clickButton(page, "Hash param garage");
    await expect.poll(async () => selectedRobot(page)).toContain("Garage");
});

test("view tabs, Back, Forward and reload keep the chosen robot", async ({ loggedIn: page }) => {
    await openDashboard(page, "/e2e-station/vacuum?robot=garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await page.getByRole("tab", { name: "Other" }).click();
    await page.waitForURL("**/e2e-station/other**");
    await page.getByRole("tab", { name: "Vacuum" }).click();
    await page.waitForURL("**/e2e-station/vacuum**");
    expect(await selectedRobot(page)).toContain("Garage");

    await page.goBack();
    await page.waitForURL("**/e2e-station/other**");
    await page.goForward();
    await page.waitForURL("**/e2e-station/vacuum**");
    expect(await selectedRobot(page)).toContain("Garage");

    await page.reload();
    expect(await selectedRobot(page)).toContain("Garage");
});

test("after a hash arrival and a tab click, resize and more-info do not snap back", async ({ loggedIn: page }) => {
    await openDashboard(page, "/e2e-station/vacuum#garage");
    expect(await selectedRobot(page)).toContain("Garage");

    await page.locator("vacuum-station-card .robot-tab", { hasText: "Upstairs" }).click();
    expect(await selectedRobot(page)).toContain("Upstairs");
    expect(new URL(page.url()).searchParams.get("robot")).toBe("upstairs");

    await page.setViewportSize({ width: 900, height: 800 });
    expect(await selectedRobot(page)).toContain("Upstairs");

    await page.evaluate(() => {
        document.querySelector("home-assistant")?.dispatchEvent(
            new CustomEvent("hass-more-info", {
                bubbles: true,
                composed: true,
                detail: { entityId: "vacuum.fake_vacuum" },
            }),
        );
    });
    const dialog = page.locator("ha-more-info-dialog, more-info-dialog").first();
    await dialog.waitFor({ timeout: 15_000 });
    expect(await selectedRobot(page)).toContain("Upstairs");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 15_000 });
    expect(await selectedRobot(page)).toContain("Upstairs");
});
