import { afterEach, describe, expect, it, vi } from "vitest";

import { polygonContains } from "../../src/model/geometry";
import { fillEnclosedAreas, reserve } from "../../src/model/room-detection/components";
import { convexHull, hullAgreement, polygonRowSpans } from "../../src/model/room-detection/geometry";
import type { GrowLimits, RoomEntry } from "../../src/model/room-detection/shared";
import type { PointType } from "../../src/types/types";

/**
 * Issue #6: tracing a 2034 x 1709 Valetudo map held the main thread for about ten seconds. Half of
 * that went to comparing each traced room with its published outline pixel by pixel, and every
 * small enclosed area allocated two maps of the whole image. Both now cost what the work needs and
 * give the same result.
 *
 * The suite missed it because the performance budget traces a 1024 x 1024 map whose rooms publish
 * bounds only, so the outline comparison never ran there.
 */

/** A deterministic sequence in [0, 1). */
function random(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 2 ** 32;
    };
}

function shape(next: () => number, size: number, points = 12): PointType[] {
    return Array.from({ length: points }, (): PointType => [
        Math.round(next() * size * 4) / 4,
        Math.round(next() * size * 4) / 4,
    ]);
}

/** The per-pixel comparison the row spans replace. */
function referenceAgreement(first: PointType[], second: PointType[]): number {
    const [a, b] = [convexHull(first), convexHull(second)];
    const all = [...a, ...b];
    let intersection = 0;
    let union = 0;
    for (let y = Math.floor(Math.min(...all.map(p => p[1]))); y < Math.ceil(Math.max(...all.map(p => p[1]))); y++) {
        for (let x = Math.floor(Math.min(...all.map(p => p[0]))); x < Math.ceil(Math.max(...all.map(p => p[0]))); x++) {
            const inA = polygonContains(a, x + 0.5, y + 0.5);
            const inB = polygonContains(b, x + 0.5, y + 0.5);
            if (inA || inB) union++;
            if (inA && inB) intersection++;
        }
    }
    return union === 0 ? 0 : intersection / union;
}

/** Points that count how often they are read. */
function counted(points: PointType[], reads: { count: number }): PointType[] {
    return points.map(([x, y]) => {
        const point: number[] = [];
        Object.defineProperty(point, 0, { get: () => (reads.count++, x) });
        Object.defineProperty(point, 1, { get: () => (reads.count++, y) });
        return point as unknown as PointType;
    });
}

function entry(polygon: PointType[], size: number): RoomEntry {
    return {
        id: "1",
        bounds: { left: 0, top: 0, right: size - 1, bottom: size - 1 },
        polygon,
        detectable: false,
        ownOutline: true,
        colorKeys: [],
        backgroundKeys: new Set(),
    };
}

afterEach(() => vi.unstubAllGlobals());

describe("room detection on large maps (#6)", () => {
    it("compares outlines exactly as the per-pixel test did", () => {
        const next = random(6);
        for (let run = 0; run < 40; run++) {
            const first = shape(next, 60);
            const second = shape(next, 60);
            expect(hullAgreement(first, second)).toBe(referenceAgreement(first, second));
        }
        const square: PointType[] = [
            [0.5, 0.5],
            [10.5, 0.5],
            [10.5, 10.5],
            [0.5, 10.5],
        ];
        const shifted = square.map(([x, y]): PointType => [x + 3, y + 2]);
        expect(hullAgreement(square, shifted)).toBe(referenceAgreement(square, shifted));
    });

    it("fills a concave outline exactly as the per-pixel test did", () => {
        const next = random(11);
        const size = 50;
        for (let run = 0; run < 20; run++) {
            const polygon = shape(next, size);
            const expected = new Uint8Array(size * size);
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    if (polygonContains(polygon, x + 0.5, y + 0.5)) expected[y * size + x] = 1;
                }
            }
            expect(reserve([entry(polygon, size)], size, size)).toEqual(expected);
        }
        const broken: PointType[] = [
            [Number.NaN, 0],
            [8, 4],
            [2, 10],
            [0, 4],
        ];
        const spans = polygonRowSpans(broken, 6, 0, 10);
        for (let x = 0; x < 10; x++) {
            let inside = false;
            for (let at = 0; at < spans.length; at += 2) if (x >= spans[at] && x < spans[at + 1]) inside = true;
            expect(inside).toBe(polygonContains(broken, x + 0.5, 6.5));
        }
    });

    it("reads an outline's points per row, not per pixel", () => {
        const size = 400;
        const outline: PointType[] = [
            [0, 0],
            [size, 0],
            [size, size],
            [0, size],
        ];
        const agreement = { count: 0 };
        expect(hullAgreement(counted(outline, agreement), counted(outline, agreement))).toBe(1);
        expect(agreement.count).toBeLessThan(size * 100);

        const fill = { count: 0 };
        reserve([entry(counted(outline, fill), size)], size, size);
        expect(fill.count).toBeLessThan(size * 100);
    });

    it("fills many enclosed areas without a map of the whole image for each", () => {
        const size = 200;
        const labels = new Int16Array(size * size).fill(0);
        let holes = 0;
        for (let y = 2; y < size - 2; y += 4) {
            for (let x = 2; x < size - 2; x += 4) {
                labels[y * size + x] = -1;
                holes++;
            }
        }
        const grow: GrowLimits = {
            labelBounds: [{ left: 0, top: 0, right: size - 1, bottom: size - 1 }],
            reserved: new Uint8Array(labels.length),
            labelColors: [1],
            usedKeys: new Set([1]),
            imageData: { width: size, height: size, data: new Uint8ClampedArray(labels.length * 4) },
        };
        let imageSized = 0;
        const Original = Uint8Array;
        vi.stubGlobal(
            "Uint8Array",
            class extends Original {
                constructor(length: number) {
                    super(length);
                    if (length === labels.length) imageSized++;
                }
            },
        );
        fillEnclosedAreas(labels, size, size, grow);
        vi.unstubAllGlobals();
        expect(holes).toBeGreaterThan(1000);
        expect(labels.every(label => label === 0)).toBe(true);
        expect(imageSized).toBeLessThan(10);
    });
});
