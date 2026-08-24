import * as crypto from 'crypto';

export interface HslColor {
	h: number; // 0-360
	s: number; // 0-100
	l: number; // 0-100
}

/**
 * Derives a deterministic hue (0-359) from an arbitrary string using a SHA-256 digest.
 */
export function hashToHue(input: string): number {
	const digest = crypto.createHash('sha256').update(input).digest();
	// Use the first 4 bytes as a 32-bit unsigned integer for good bit distribution.
	const value = digest.readUInt32BE(0);
	return value % 360;
}

export function generateBaseColor(seedInput: string, saturation: number, lightness: number): HslColor {
	return {
		h: hashToHue(seedInput),
		s: clamp(saturation, 0, 100),
		l: clamp(lightness, 0, 100),
	};
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/**
 * Converts HSL (h: 0-360, s/l: 0-100) to a "#rrggbb" hex string.
 */
export function hslToHex({ h, s, l }: HslColor): string {
	const sNorm = s / 100;
	const lNorm = l / 100;
	const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
	const hPrime = h / 60;
	const x = c * (1 - Math.abs((hPrime % 2) - 1));
	let r = 0, g = 0, b = 0;

	if (hPrime >= 0 && hPrime < 1) { r = c; g = x; b = 0; }
	else if (hPrime < 2) { r = x; g = c; b = 0; }
	else if (hPrime < 3) { r = 0; g = c; b = x; }
	else if (hPrime < 4) { r = 0; g = x; b = c; }
	else if (hPrime < 5) { r = x; g = 0; b = c; }
	else { r = c; g = 0; b = x; }

	const m = lNorm - c / 2;
	const toHex = (v: number) => {
		const n = Math.round((v + m) * 255);
		return clamp(n, 0, 255).toString(16).padStart(2, '0');
	};
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

interface Rgb {
	r: number;
	g: number;
	b: number;
}

function hexToRgb(hex: string): Rgb {
	return {
		r: parseInt(hex.slice(1, 3), 16),
		g: parseInt(hex.slice(3, 5), 16),
		b: parseInt(hex.slice(5, 7), 16),
	};
}

function rgbToHex({ r, g, b }: Rgb): string {
	const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * WCAG relative luminance (0-1) of a hex color.
 */
export function relativeLuminance(hex: string): number {
	const { r, g, b } = hexToRgb(hex);
	const linearize = (v: number) => {
		const c = v / 255;
		return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	};
	return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * WCAG contrast ratio (1-21) between two hex colors.
 */
export function contrastRatio(hexA: string, hexB: string): number {
	const l1 = relativeLuminance(hexA);
	const l2 = relativeLuminance(hexB);
	const [lighter, darker] = l1 >= l2 ? [l1, l2] : [l2, l1];
	return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks whichever of black or white yields the higher WCAG contrast ratio against a hex
 * background. A plain luminance > 0.5 threshold is not always correct for saturated colors
 * (e.g. pure red has luminance ~0.21 but pairs better with black than white).
 */
export function contrastingForeground(hex: string): string {
	return contrastRatio('#000000', hex) >= contrastRatio('#ffffff', hex) ? '#000000' : '#ffffff';
}

function mix(hexA: string, hexB: string, t: number): string {
	const a = hexToRgb(hexA);
	const b = hexToRgb(hexB);
	return rgbToHex({
		r: a.r + (b.r - a.r) * t,
		g: a.g + (b.g - a.g) * t,
		b: a.b + (b.b - a.b) * t,
	});
}

/**
 * Computes an opaque, readable color for a given background: starts from black or white
 * (whichever contrasts better) and mixes it towards the background just enough to meet the
 * requested WCAG contrast ratio. Always returns a solid (non-tinted, non-translucent) hex
 * color, so the result never picks up an unrelated hue from compositing over the background.
 */
export function pickReadableColor(backgroundHex: string, targetContrast: number): string {
	const extreme = contrastingForeground(backgroundHex);
	const maxContrast = contrastRatio(extreme, backgroundHex);
	if (maxContrast <= targetContrast) {
		return extreme;
	}

	// Binary search the mix ratio (0 = pure extreme color, 1 = background) for the
	// largest amount of blending that still satisfies the target contrast ratio.
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 20; i++) {
		const mid = (lo + hi) / 2;
		const candidate = mix(extreme, backgroundHex, mid);
		if (contrastRatio(candidate, backgroundHex) >= targetContrast) {
			lo = mid;
		} else {
			hi = mid;
		}
	}
	return mix(extreme, backgroundHex, lo);
}

export interface GeneratedPalette {
	hex: string;
	foreground: string;
	hue: number;
	titleBarActiveBackground: string;
	titleBarActiveForeground: string;
	titleBarInactiveBackground: string;
	statusBarBackground: string;
	statusBarForeground: string;
	activityBarBackground: string;
	activityBarForeground: string;
	activityBarInactiveForeground: string;
	activityBarActiveBorder: string;
	activityBarBadgeBackground: string;
	activityBarBadgeForeground: string;
}

/**
 * Builds a full color palette for the VS Code chrome from one deterministic base hue,
 * varying only lightness so all regions feel like a cohesive theme.
 */
export function generatePalette(seedInput: string, saturation: number, lightness: number): GeneratedPalette {
	const base = generateBaseColor(seedInput, saturation, lightness);
	const hex = hslToHex(base);
	const foreground = contrastingForeground(hex);

	const inactive = hslToHex({ ...base, l: clamp(base.l + 10, 0, 100) });
	const statusBar = hslToHex({ ...base, l: clamp(base.l - 4, 0, 100) });
	const activityBar = hslToHex({ ...base, l: clamp(base.l - 2, 0, 100) });
	const badge = hslToHex({ ...base, l: clamp(base.l + 18, 0, 100) });
	// active icon: high contrast; inactive icon: still readable but visually de-emphasized,
	// both computed to guarantee a WCAG contrast ratio against this exact background
	const activityBarForeground = pickReadableColor(activityBar, 7);
	const activityBarInactiveForeground = pickReadableColor(activityBar, 3);

	return {
		hex,
		foreground,
		hue: base.h,
		titleBarActiveBackground: hex,
		titleBarActiveForeground: foreground,
		titleBarInactiveBackground: inactive,
		statusBarBackground: statusBar,
		statusBarForeground: contrastingForeground(statusBar),
		activityBarBackground: activityBar,
		activityBarForeground,
		activityBarInactiveForeground,
		activityBarActiveBorder: activityBarForeground,
		activityBarBadgeBackground: badge,
		activityBarBadgeForeground: contrastingForeground(badge),
	};
}
