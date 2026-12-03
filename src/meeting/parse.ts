// stenographer/src/meeting/parse.ts
//
// Reads a meeting transcript (Granola paste, VTT, SRT, Zoom chat, or plain
// "Name: words" text) without touching the vault. Nothing is dropped: text it
// can't make sense of comes back as `plainText`.

import type { TranscriptSegment } from '../types/stenographer';

export type MeetingSource = 'granola' | 'zoom' | 'meet' | 'teams' | 'webex' | 'other';
export type MeetingLabel = 'Transcript' | 'Chat';

export interface ParsedMeeting {
    source: MeetingSource;
    label: MeetingLabel;
    title: string | null;
    /** YYYY-MM-DD, or null when the text doesn't say. */
    date: string | null;
    timed: boolean;
    segments: TranscriptSegment[];
    /** Set only when no structure was recognized. */
    plainText: string | null;
    /** In order of first appearance. */
    speakers: string[];
    words: number;
    warnings: string[];
}

const TIMING = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const LABELED = /^([^\s:<>][^:<>]{0,59}?):(?:[ \t]+(.*))?$/;
const CHAT = /^(\d{1,2}):(\d{2}):(\d{2})\t\s*(?:From\s+)?(.+?)\s*:\t(.*)$/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** "Nov 30, 2026", "30 November 2026", or "2026-11-30" → "2026-11-30". */
export function parseDate(text: string): string | null {
    const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
    if (iso !== null) return isRealDate(iso[0]) ? iso[0] : null;

    const us = /\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/.exec(text);
    const eu = /\b(\d{1,2}) ([A-Za-z]{3,9})\.?,? (\d{4})\b/.exec(text);
    const parts = us !== null ? [us[1], us[2], us[3]] : eu !== null ? [eu[2], eu[1], eu[3]] : null;
    if (parts === null) return null;
    const month = MONTHS.indexOf((parts[0] ?? '').slice(0, 3).toLowerCase()) + 1;
    if (month === 0) return null;
    const date = `${parts[2]}-${String(month).padStart(2, '0')}-${(parts[1] ?? '').padStart(2, '0')}`;
    return isRealDate(date) ? date : null;
}

export function isRealDate(date: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function parseMeeting(raw: string): ParsedMeeting {
    const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    const lines = text.split('\n');

    if (lines.some(line => TIMING.test(line))) return parseCaptions(lines);
    if (lines.some(line => CHAT.test(line)) && CHAT.test(lines[0] ?? '')) return parseChat(lines);
    return parsePlain(text);
}

/** An attendance export: contact details, never a transcript. */
export function looksLikeAttendance(raw: string): boolean {
    const first = raw.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
    return first.split(/[,\t]/).length >= 3 && /e-?mail/i.test(first) && !/-->/.test(raw);
}

function finish(base: Partial<ParsedMeeting>, segments: TranscriptSegment[]): ParsedMeeting {
    const speakers = [...new Set(segments.map(s => s.speaker).filter((s): s is string => s !== null))];
    return {
        source: 'other', label: 'Transcript', title: null, date: null, timed: false, plainText: null, warnings: [],
        ...base,
        segments,
        speakers,
        words: countWords(segments.map(s => s.text).join(' ')) + countWords(base.plainText ?? ''),
    };
}

function toMs(stamp: string): number {
    const [clock = '0', fraction = '0'] = stamp.split(/[.,]/);
    const seconds = clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
    return seconds * 1000 + Number(fraction.padEnd(3, '0'));
}

function decode(text: string): string {
    return text
        .replace(/<\/?(?:c|i|b|u|ruby|rt|lang|v)(?:[.\s][^>]*)?>|<\d[\d:.]*>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
        .replace(/&lrm;|&rlm;/g, '').replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/** VTT and SRT. */
function parseCaptions(lines: string[]): ParsedMeeting {
    const cues: TranscriptSegment[] = [];
    const warnings: string[] = [];
    let voiced = false;

    for (let i = 0; i < lines.length; i += 1) {
        const timing = TIMING.exec(lines[i] ?? '');
        if (timing === null) continue;
        const start = toMs(timing[1] ?? '0');
        const end = toMs(timing[2] ?? '0');

        const body: string[] = [];
        while (i + 1 < lines.length && (lines[i + 1] ?? '').trim() !== '' && !TIMING.test(lines[i + 1] ?? '')) {
            // A bare number directly above the next timing line is its id.
            if (/^\d+$/.test((lines[i + 1] ?? '').trim()) && TIMING.test(lines[i + 2] ?? '')) break;
            i += 1;
            body.push(lines[i] ?? '');
        }

        const joined = body.join(' ');
        const voices = [...joined.matchAll(/<v(?:\.[^\s>]*)?\s+([^>]+)>(.*?)(?=<\/v>|<v[.\s]|$)/g)];
        if (voices.length > 0) {
            voiced = true;
            const before = decode(joined.slice(0, voices[0]?.index ?? 0));
            if (before !== '') cues.push({ offsetMs: start, durationMs: end - start, text: before, speaker: null });
            for (const [k, voice] of voices.entries()) {
                // Words after a closing tag have no named speaker, but are still words.
                const from = (voice.index ?? 0) + voice[0].length;
                const to = voices[k + 1]?.index ?? joined.length;
                cues.push({ offsetMs: start, durationMs: end - start, text: decode(voice[2] ?? ''), speaker: decode(voice[1] ?? '') });
                const after = decode(joined.slice(from, to));
                if (after !== '') cues.push({ offsetMs: start, durationMs: end - start, text: after, speaker: null });
            }
        } else {
            cues.push({ offsetMs: start, durationMs: end - start, text: decode(joined), speaker: null });
        }
    }

    // "Name: words" counts as a speaker only when most captions are written
    // that way. Otherwise a sentence with a colon would become a person.
    const labeled = cues.filter(cue => LABELED.test(cue.text)).length;
    const named = !voiced && labeled > 0 && labeled >= cues.length * 0.6;
    if (named) {
        for (const cue of cues) {
            const match = LABELED.exec(cue.text);
            if (match === null) continue;
            cue.speaker = (match[1] ?? '').trim();
            cue.text = (match[2] ?? '').trim();
        }
    }

    const backward = cues.filter((cue, i) => i > 0 && cue.offsetMs < (cues[i - 1]?.offsetMs ?? 0)).length;
    if (backward > 0) warnings.push(`${backward} captions go backward in time. The file may be out of order.`);
    const filled = cues.filter(cue => cue.text !== '');
    if (filled.length < cues.length) warnings.push(`${cues.length - filled.length} captions had no words.`);

    return finish({ source: named ? 'zoom' : voiced ? 'teams' : 'other', timed: true, warnings }, filled);
}

/** Zoom's chat export: time, name, message, separated by tabs. */
function parseChat(lines: string[]): ParsedMeeting {
    const messages: TranscriptSegment[] = [];
    for (const line of lines) {
        const match = CHAT.exec(line);
        if (match !== null) {
            const offsetMs = (Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000;
            messages.push({ offsetMs, durationMs: 0, speaker: match[4] ?? null, text: (match[5] ?? '').trim() });
        } else if (line.trim() !== '') {
            const last = messages[messages.length - 1];
            if (last !== undefined) last.text = `${last.text} ${line.trim()}`.trim();
        }
    }
    return finish({ source: 'zoom', label: 'Chat', timed: true }, messages);
}

/** Granola's copied text, or any text where most lines are "Name: words". */
function parsePlain(text: string): ParsedMeeting {
    const marker = /^Transcript:[ \t]*$/m.exec(text);
    const header = marker !== null ? text.slice(0, marker.index) : '';
    const granola = /^Meeting Title:/m.test(header);
    const body = granola && marker !== null ? text.slice(marker.index + marker[0].length).trim() : text;
    const title = granola ? (/^Meeting Title:[ \t]*(.+)$/m.exec(header)?.[1]?.trim() ?? null) : null;
    const dateLine = granola ? (/^Date:[ \t]*(.+)$/m.exec(header)?.[1] ?? '') : '';
    const base: Partial<ParsedMeeting> = {
        source: granola ? 'granola' : 'other',
        title,
        date: parseDate(dateLine) ?? (title !== null ? parseDate(title) : null),
    };

    const lines = body.split('\n').filter(line => line.trim() !== '');
    const labeled = lines.filter(line => LABELED.test(line.trim())).length;
    if (labeled < 2 || labeled < lines.length * 0.5) return finish({ ...base, plainText: body }, []);

    const turns: TranscriptSegment[] = [];
    for (const line of lines) {
        const match = LABELED.exec(line.trim());
        const last = turns[turns.length - 1];
        if (match !== null) {
            turns.push({ offsetMs: 0, durationMs: 0, speaker: (match[1] ?? '').trim(), text: (match[2] ?? '').trim() });
        } else if (last !== undefined) {
            last.text = `${last.text} ${line.trim()}`.trim();
        } else {
            turns.push({ offsetMs: 0, durationMs: 0, speaker: null, text: line.trim() });
        }
    }
    return finish(base, turns);
}
