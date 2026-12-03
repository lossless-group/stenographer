// stenographer/src/transcript/lfm.ts
//
// Renders a normalized TranscriptResult into the Lossless Flavored Markdown
// `:::transcript` container directive.
//
// The LFM invariant from the spec: the block must read correctly as plain
// markdown in any editor AND remain hydratable by an LFM-aware renderer. That
// rules out HTML wrappers and any syntax that only makes sense post-hydration.

import type { TranscriptResult, TranscriptSegment } from '../types/stenographer';

/** `[HH:MM:SS]`, or `[MM:SS]` under an hour. LFM's planned `:::transcript` support will read both. */
export function formatTimestamp(ms: number): string {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n: number): string => String(n).padStart(2, '0');
    return hours > 0
        ? `[${pad(hours)}:${pad(minutes)}:${pad(seconds)}]`
        : `[${pad(minutes)}:${pad(seconds)}]`;
}

/** Where a sentence ends: punctuation, any closing quote, then a space. */
const SENTENCE_END = /[.?!…]["'”’)\]]*(?=\s)|[。！？।]["'”’」』）]*/g;
const ABBREVIATION = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|e\.g|i\.e|[A-Z])\.$/;

/** Positions just past the end of each sentence in `text`. */
function sentenceEnds(text: string): number[] {
    const ends: number[] = [];
    for (const match of text.matchAll(SENTENCE_END)) {
        const end = match.index + match[0].length;
        if (!ABBREVIATION.test(text.slice(Math.max(0, end - 8), end))) ends.push(end);
    }
    if (ends[ends.length - 1] !== text.length) ends.push(text.length);
    return ends;
}

/**
 * Join one speaker's captions into paragraphs of whole sentences, up to about
 * `targetChars`. Captions arrive as fragments that stop anywhere.
 *
 * A speaker change always starts a new paragraph. A sentence over twice the
 * target (usually captions with no punctuation) is cut between words. When a
 * paragraph starts partway through a caption, its time is estimated from its
 * position in that caption.
 */
export function groupSegments(
    segments: readonly TranscriptSegment[],
    targetChars: number,
): TranscriptSegment[] {
    const grouped: TranscriptSegment[] = [];
    let run: TranscriptSegment[] = [];

    const flush = (): void => {
        if (run.length > 0) grouped.push(...paragraphs(run, targetChars));
        run = [];
    };

    for (const segment of segments) {
        const text = segment.text.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        if (run.length > 0 && run[0]?.speaker !== segment.speaker) flush();
        run.push({ ...segment, text });
    }
    flush();
    return grouped;
}

function paragraphs(run: TranscriptSegment[], targetChars: number): TranscriptSegment[] {
    const starts: number[] = [];
    let text = '';
    for (const segment of run) {
        if (text !== '') text += ' ';
        starts.push(text.length);
        text += segment.text;
    }

    const timeAt = (position: number, atEnd: boolean): number => {
        let i = starts.length - 1;
        while (i > 0 && (starts[i] ?? 0) > (atEnd ? position - 1 : position)) i -= 1;
        const segment = run[i];
        if (segment === undefined) return 0;
        const share = Math.min(1, (position - (starts[i] ?? 0)) / Math.max(1, segment.text.length));
        return Math.round(segment.offsetMs + segment.durationMs * share);
    };

    // Break points: sentence ends, plus word breaks inside overlong sentences.
    const breaks: number[] = [];
    let from = 0;
    for (const end of sentenceEnds(text)) {
        while (end - from > targetChars * 2) {
            const space = text.lastIndexOf(' ', from + targetChars);
            if (space <= from) break;
            breaks.push(space);
            from = space;
        }
        breaks.push(end);
        from = end;
    }

    const out: TranscriptSegment[] = [];
    const push = (start: number, end: number): void => {
        const piece = text.slice(start, end);
        const body = piece.trim();
        if (body === '') return;
        const first = start + (piece.length - piece.trimStart().length);
        const offsetMs = timeAt(first, false);
        out.push({
            offsetMs,
            durationMs: Math.max(0, timeAt(end, true) - offsetMs),
            text: body,
            speaker: run[0]?.speaker ?? null,
        });
    };

    let start = 0;
    let last = 0;
    for (const end of breaks) {
        if (last > start && end - start > targetChars) {
            push(start, last);
            start = last;
        }
        last = end;
    }
    push(start, text.length);
    return out;
}

/**
 * Spoken or typed words must stay words: no closing the block early, and no
 * HTML or embedded images from whoever was in the chat.
 */
export function escapeWords(text: string): string {
    return text
        .replace(/^(\s*):::/gm, '$1\\:::')
        .replace(/<(?=[a-z/!])/gi, '\\<')
        .replace(/!\[/g, '!\\[');
}

export interface RenderOptions {
    /** Approximate characters per paragraph. */
    targetChars: number;
    /** Emit `**Speaker**:` prefixes when the engine returned diarization. */
    includeSpeakers: boolean;
    /** False when the source had no times. Defaults to true. */
    timed?: boolean;
    /** Name a speaker once, not on each of their paragraphs in a row. */
    nameOnce?: boolean;
    /** Join segments into paragraphs. Off for chat, where each message stands alone. */
    group?: boolean;
}

/**
 * Produce the full `:::transcript` block. Always returns a well-formed block,
 * even for an empty transcript — a note with an empty transcript block is
 * debuggable; a note with a half-open directive corrupts every renderer
 * downstream of it.
 */
export function renderTranscriptBlock(
    result: Pick<TranscriptResult, 'segments' | 'plainText'>,
    options: RenderOptions,
): string {
    const lines: string[] = [':::transcript'];
    const { timed = true, nameOnce = false, group = true } = options;

    if (result.segments.length > 0) {
        const segments = group ? groupSegments(result.segments, options.targetChars) : result.segments;
        let previous: string | null = null;
        for (const segment of segments) {
            const named = options.includeSpeakers && segment.speaker !== null &&
                !(nameOnce && segment.speaker === previous);
            const parts = [
                timed ? formatTimestamp(segment.offsetMs) : '',
                named ? `**${escapeWords(segment.speaker ?? '')}**:` : '',
                escapeWords(segment.text),
            ];
            lines.push(parts.filter(part => part !== '').join(' '), '');
            previous = segment.speaker;
        }
        // Drop the trailing blank so the closing fence sits tight against text.
        if (lines[lines.length - 1] === '') lines.pop();
    } else if (result.plainText !== null && result.plainText.trim() !== '') {
        // No timing available — still a valid transcript, just untimed.
        lines.push(escapeWords(result.plainText.trim()));
    }

    lines.push(':::');
    return lines.join('\n');
}
