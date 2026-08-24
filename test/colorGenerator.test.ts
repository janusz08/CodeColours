import * as assert from 'assert';
import {
	generatePalette,
	hashToHue,
	hslToHex,
	contrastingForeground,
	contrastRatio,
	pickReadableColor,
} from '../src/colorGenerator';

describe('colorGenerator', () => {
	it('hashToHue is deterministic for the same input', () => {
		assert.strictEqual(hashToHue('/Users/janusz/Projects/foo'), hashToHue('/Users/janusz/Projects/foo'));
	});

	it('hashToHue differs for different inputs (no collision for these samples)', () => {
		assert.notStrictEqual(hashToHue('/Users/janusz/Projects/foo'), hashToHue('/Users/janusz/Projects/bar'));
	});

	it('hashToHue stays within [0, 360)', () => {
		for (const input of ['a', 'b', 'some/long/path/to/project', '']) {
			const hue = hashToHue(input);
			assert.ok(hue >= 0 && hue < 360, `hue ${hue} out of range`);
		}
	});

	it('hslToHex produces a valid hex color', () => {
		const hex = hslToHex({ h: 120, s: 50, l: 50 });
		assert.match(hex, /^#[0-9a-f]{6}$/);
	});

	it('contrastingForeground returns black for light backgrounds and white for dark ones', () => {
		assert.strictEqual(contrastingForeground('#ffffff'), '#000000');
		assert.strictEqual(contrastingForeground('#000000'), '#ffffff');
	});

	it('generatePalette is fully deterministic for the same seed and settings', () => {
		const p1 = generatePalette('/Users/janusz/Projects/CodeColors', 55, 38);
		const p2 = generatePalette('/Users/janusz/Projects/CodeColors', 55, 38);
		assert.deepStrictEqual(p1, p2);
	});

	it('generatePalette changes when the seed changes', () => {
		const p1 = generatePalette('/Users/janusz/Projects/CodeColors', 55, 38);
		const p2 = generatePalette('/Users/janusz/Projects/OtherProject', 55, 38);
		assert.notStrictEqual(p1.hex, p2.hex);
	});

	it('contrastRatio is 21 for black vs white and 1 for identical colors', () => {
		assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.01);
		assert.strictEqual(contrastRatio('#336699', '#336699'), 1);
	});

	it('pickReadableColor meets the requested contrast ratio against saturated backgrounds', () => {
		const backgrounds = ['#ff0000', '#00cc44', '#123456', '#eeeeee', '#7a2d8c'];
		for (const bg of backgrounds) {
			for (const target of [3, 4.5, 7]) {
				const color = pickReadableColor(bg, target);
				const achieved = contrastRatio(color, bg);
				const maxPossible = Math.max(contrastRatio('#000000', bg), contrastRatio('#ffffff', bg));
				const expectedMin = Math.min(target, maxPossible);
				assert.ok(
					achieved >= expectedMin - 0.05,
					`expected contrast >= ${expectedMin} for ${color} on ${bg}, got ${achieved}`
				);
			}
		}
	});

	it('pickReadableColor increases contrast as the requested ratio increases', () => {
		const bg = '#1a7a3a';
		const low = contrastRatio(pickReadableColor(bg, 3), bg);
		const high = contrastRatio(pickReadableColor(bg, 7), bg);
		assert.ok(high >= low, `expected contrast for target 7 (${high}) >= target 3 (${low})`);
	});
});
