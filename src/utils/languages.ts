// stenographer/src/utils/languages.ts
//
// Which caption track to ask for. A YouTube video can carry twenty of them,
// and with no language in the request Supadata returns whichever is listed
// first, which may have nothing to do with the language spoken.

/** Codes YouTube still uses that were later renamed. */
const RENAMED: Readonly<Record<string, string>> = { iw: 'he', in: 'id', ji: 'yi' };

/** Codes that name the same thing compare equal: `EN_us` → `en-us`, `iw` → `he`. */
function canonical(code: string): string {
    const [base = '', ...rest] = code.trim().toLowerCase().replace(/_/g, '-').split('-');
    return [RENAMED[base] ?? base, ...rest].join('-');
}

/** `en-US` → `en`. */
export function baseLanguage(code: string): string {
    return canonical(code).split('-')[0] ?? '';
}

/** True when both codes name the same language, ignoring region. */
export function sameLanguage(a: string, b: string): boolean {
    return baseLanguage(a) === baseLanguage(b);
}

/**
 * Languages to try, in order: what the user typed (`"es, en"`), or else the
 * language Obsidian is set to. English comes last either way, because a
 * translation most readers can work with beats an arbitrary first track.
 */
export function preferredLanguages(typed: string, appLanguage: string): string[] {
    const own = typed.split(/[\s,;]+/).filter(code => code !== '');
    const wanted = own.length > 0 ? own : [appLanguage];
    const out: string[] = [];
    for (const code of [...wanted, 'en']) {
        if (code !== '' && !out.some(seen => canonical(seen) === canonical(code))) out.push(code);
    }
    return out;
}

/** The best available track for an ordered list of preferences, or null. */
export function pickLanguage(
    preferred: readonly string[],
    available: readonly string[],
): string | null {
    for (const want of preferred) {
        const match =
            available.find(code => canonical(code) === canonical(want)) ??
            available.find(code => canonical(code) === baseLanguage(want)) ??
            available.find(code => sameLanguage(code, want));
        if (match !== undefined) return match;
    }
    return null;
}

/** `bn` → `Bengali`. Falls back to the code itself. */
export function languageName(code: string): string {
    try {
        return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
    } catch {
        return code;
    }
}
