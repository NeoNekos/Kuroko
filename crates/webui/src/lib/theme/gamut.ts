/**
 * sRGB gamut math for OKLCH, following Björn Ottosson's reference conversion.
 *
 * The theme derives accent chroma from the gamut ceiling instead of using a
 * fixed number. A fixed chroma is the reason the old palette looked plastic:
 * at the accent lightnesses the ceiling swings roughly fourfold across hues
 * (0.035 at cyan versus 0.141 at blue for L=0.205), so one value either clamps
 * every hue to its most saturated edge colour or starves the wide ones.
 */

const LMS_TO_LINEAR_SRGB = [
    [4.0767416621, -3.3077115913, 0.2309699292],
    [-1.2684380046, 2.6097574011, -0.3413193965],
    [-0.0041960863, -0.7034186147, 1.707614701],
] as const;

const TOLERANCE = 1e-6;

function oklchToLinearSrgb(
    lightness: number,
    chroma: number,
    hue: number,
): [number, number, number] {
    const radians = (hue * Math.PI) / 180;
    const a = chroma * Math.cos(radians);
    const b = chroma * Math.sin(radians);
    const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
        LMS_TO_LINEAR_SRGB[0][0] * long +
            LMS_TO_LINEAR_SRGB[0][1] * medium +
            LMS_TO_LINEAR_SRGB[0][2] * short,
        LMS_TO_LINEAR_SRGB[1][0] * long +
            LMS_TO_LINEAR_SRGB[1][1] * medium +
            LMS_TO_LINEAR_SRGB[1][2] * short,
        LMS_TO_LINEAR_SRGB[2][0] * long +
            LMS_TO_LINEAR_SRGB[2][1] * medium +
            LMS_TO_LINEAR_SRGB[2][2] * short,
    ];
}

function inSrgbGamut(lightness: number, chroma: number, hue: number): boolean {
    return oklchToLinearSrgb(lightness, chroma, hue).every(
        (channel) => channel >= -TOLERANCE && channel <= 1 + TOLERANCE,
    );
}

export function maxChroma(lightness: number, hue: number): number {
    if (!inSrgbGamut(lightness, 0, hue)) return 0;
    let low = 0;
    let high = 0.5;
    for (let step = 0; step < 20; step += 1) {
        const middle = (low + high) / 2;
        if (inSrgbGamut(lightness, middle, hue)) low = middle;
        else high = middle;
    }
    return low;
}

export type AccentRole = "primary" | "ring" | "link";

/**
 * Lightness of each accent token, mirroring the `oklch()` literals in
 * style/base.css. Chroma is derived from these, so the two must stay in sync.
 */
const ACCENT_LIGHTNESS: Record<"light" | "dark", Record<AccentRole, number>> = {
    light: { primary: 0.205, ring: 0.708, link: 0.45 },
    dark: { primary: 0.922, ring: 0.556, link: 0.78 },
};

/**
 * Target chroma per role — the perceptual budget. Spent whenever the gamut
 * allows, so most hues land on identical saturation instead of inheriting the
 * gamut's own lopsidedness. Primary and ring stay restrained so buttons keep
 * their near-black/near-white identity; a link leans further because colour is
 * its only affordance.
 */
const ACCENT_BUDGET: Record<AccentRole, number> = {
    primary: 0.045,
    ring: 0.06,
    link: 0.1,
};

/**
 * Share of the ceiling a gamut-limited hue may spend instead. Below 1 so no
 * colour sits exactly on the boundary, where gamut mapping starts shifting hue.
 */
const CEILING_SHARE = 0.85;

export function accentChroma(
    appearance: "light" | "dark",
    hue: number,
): Record<AccentRole, number> {
    const lightness = ACCENT_LIGHTNESS[appearance];
    const resolve = (role: AccentRole) =>
        Math.min(
            ACCENT_BUDGET[role],
            maxChroma(lightness[role], hue) * CEILING_SHARE,
        );
    return {
        primary: resolve("primary"),
        ring: resolve("ring"),
        link: resolve("link"),
    };
}

/**
 * The hue picker track trades fidelity for legibility: it sits at a mid
 * lightness so every hue is distinguishable, while the accent itself lives at a
 * far darker or lighter lightness.
 */
const PICKER_LIGHTNESS = 0.62;
const PICKER_BUDGET = 0.14;

export function hueSwatch(hue: number): string {
    const chroma = Math.min(
        PICKER_BUDGET,
        maxChroma(PICKER_LIGHTNESS, hue) * CEILING_SHARE,
    );
    return `oklch(${PICKER_LIGHTNESS} ${chroma.toFixed(4)} ${hue.toFixed(1)})`;
}

/** Evenly spaced in-gamut stops around the hue circle, for a picker track. */
export function hueSpectrum(steps = 24): string {
    const stops: string[] = [];
    for (let index = 0; index <= steps; index += 1) {
        stops.push(hueSwatch((index / steps) * 360));
    }
    return `linear-gradient(to right, ${stops.join(", ")})`;
}
