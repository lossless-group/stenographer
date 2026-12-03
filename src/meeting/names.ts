// stenographer/src/meeting/names.ts
//
// Every file from one meeting starts with the same name, then adds a label.

import { isRealDate } from './parse';

export type NameStyle = 'vault' | 'underscore';

export interface MeetingName {
    /** Shared by every file from the meeting. */
    name: string;
    date: string | null;
    style: NameStyle;
}

const LABEL_END = /(?: - |_)(?:Transcript|Chat|Summary|Notes)(?: \(part \d+\))?$/i;

/** Read the meeting's name, date and style from a file name without its extension. */
export function readMeetingName(stem: string): MeetingName {
    const name = stem.replace(LABEL_END, '').trim();
    const style: NameStyle = name.includes('_') && !name.includes(' ') ? 'underscore' : 'vault';
    const iso = /^(\d{4}-\d{2}-\d{2})(?!\d)/.exec(name)?.[1] ?? null;
    if (iso !== null && isRealDate(iso)) return { name, date: iso, style };

    // Zoom's own name: GMT20261119-195733_Recording. The clock is UTC; the
    // meeting's day is the local one.
    const gmt = /^GMT(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
    if (gmt !== null) {
        const [y, mo, d, h, mi, s] = gmt.slice(1).map(Number) as [number, number, number, number, number, number];
        const local = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
        const pad = (n: number): string => String(n).padStart(2, '0');
        return {
            name: 'Zoom meeting',
            date: `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`,
            style: 'vault',
        };
    }
    return { name, date: null, style };
}

/** Put the date first, unless the name already starts with one. */
export function withDate(name: string, date: string, style: NameStyle): string {
    const clean = name.trim();
    if (/^\d{4}-\d{2}-\d{2}(?!\d)/.test(clean)) return clean;
    return `${date}${style === 'underscore' ? '_' : ' '}${clean}`;
}

export function labeledName(name: string, label: string, style: NameStyle): string {
    return `${name}${style === 'underscore' ? '_' : ' - '}${label}`;
}
