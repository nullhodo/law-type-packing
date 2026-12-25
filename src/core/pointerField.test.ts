import { describe, expect, it } from "vitest";
import type { PlacedGlyph } from "../types/sketch";
import { PointerField, getPush } from "./pointerField";

const FRAME_MS = 1000 / 60;
const settings = { position: { x: 0, y: 0 }, radius: 0.5, strength: 1 };
const buildGlyph = (x: number, y: number): PlacedGlyph => ({
  character: "法",
  role: "body",
  x,
  y,
  size: 0.05,
  rotation: 0,
});

describe("カーソルによる動き", () => {
  it("近い文字ほど遠ざかる向きに強く押し、範囲の外は動かさない", () => {
    const [near] = getPush(0.1, 0, settings);
    const [far] = getPush(0.4, 0, settings);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(getPush(-0.1, 0, settings)[0]).toBeCloseTo(-near);
    expect(getPush(0.6, 0, settings)).toEqual([0, 0]);
    expect(getPush(0, 0, settings).every(Number.isFinite)).toBe(true);
  });

  it("押されて動き、カーソルが離れると元の位置に戻る", () => {
    const glyphs = [buildGlyph(0.1, 0), buildGlyph(0.9, 0)];
    const field = new PointerField();
    let now = 0;
    const run = (frames: number, next: Parameters<typeof getPush>[2]) => {
      for (let frame = 0; frame < frames; frame++) {
        now += FRAME_MS;
        field.update(glyphs, next, now);
      }
    };
    run(120, settings);
    const [moved, still] = field.displace(glyphs);
    expect(moved.x).toBeCloseTo(0.1 + getPush(0.1, 0, settings)[0], 2);
    expect(still.x).toBe(0.9);
    run(240, { ...settings, position: null });
    expect(field.region).toBeNull();
    expect(field.displace(glyphs)).toBe(glyphs);
  });

  it("動いている途中で文字が増えても、ずれを保つ", () => {
    const glyphs = [buildGlyph(0.1, 0)];
    const field = new PointerField();
    for (let frame = 1; frame <= 60; frame++) {
      field.update(glyphs, settings, frame * FRAME_MS);
    }
    const before = field.displace(glyphs)[0].x;
    glyphs.push(buildGlyph(0.2, 0), buildGlyph(0.3, 0));
    field.update(glyphs, settings, 61 * FRAME_MS);
    expect(field.displace(glyphs)[0].x).toBeCloseTo(before, 2);
  });

  it("クリックで離れる向きに回りながら飛び、元の位置と角度に戻る", () => {
    const glyphs = [buildGlyph(0.2, 0), buildGlyph(-0.2, 0)];
    const field = new PointerField();
    const released = { ...settings, position: null };
    let now = 0;
    const run = (frames: number) => {
      for (let frame = 0; frame < frames; frame++) {
        now += FRAME_MS;
        field.update(glyphs, released, now);
      }
    };
    run(1);
    field.burst(0, 0, 1);
    run(20);
    const [right, left] = field.displace(glyphs);
    expect(right.x).toBeGreaterThan(0.4);
    expect(left.x).toBeLessThan(-0.4);
    expect(right.rotation).not.toBe(0);
    run(600);
    expect(field.region).toBeNull();
    expect(field.displace(glyphs)).toBe(glyphs);
  });
});
