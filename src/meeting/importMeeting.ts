// stenographer/src/meeting/importMeeting.ts
//
// Writes a parsed meeting into the vault and links it to the meeting's note.
// Nothing here uses the network.

import { type App, type TFile, normalizePath } from 'obsidian';
import { ensureFolder } from '../services/pipeline';
import { renderTranscriptBlock } from '../transcript/lfm';
import { slugifyTitle, uniquePath } from '../utils/filename';
import { formatFrontmatter } from '../utils/yamlFrontmatter';
import { labeledName, type NameStyle } from './names';
import type { MeetingLabel, MeetingSource, ParsedMeeting } from './parse';

export interface MeetingImport {
    raw: string;
    parsed: ParsedMeeting;
    /** Shared name, without the label. */
    name: string;
    style: NameStyle;
    label: MeetingLabel;
    source: MeetingSource;
    date: string;
    folder: string;
    /** The summary this belongs to, if any. */
    note: TFile | null;
    linkFromNote: boolean;
    /** Original speaker → name to write. */
    speakerNames: Record<string, string>;
    speakersProperty: boolean;
    paragraphChars: number;
}

export interface MeetingImportResult {
    file: TFile;
    /** True when this exact text was already in the vault. */
    existing: boolean;
}

/** Same text in, same short code out. */
export async function fingerprint(raw: string): Promise<string> {
    const normal = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normal));
    return [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Make a meeting's name safe to use in file names and links. */
export function safeName(name: string): string {
    return slugifyTitle(name, 'Meeting').replace(/^\.+/, '');
}

export function outputName(name: string, label: MeetingLabel, style: NameStyle): string {
    return labeledName(safeName(name), label, style);
}

/** Pure, so it can be tested without a vault. */
export function buildMeetingNote(input: MeetingImport, code: string, noteLink: string | null): string {
    const { parsed } = input;
    const rename = (speaker: string | null): string | null => {
        if (speaker === null) return null;
        const chosen = input.speakerNames[speaker]?.trim();
        return chosen === undefined || chosen === '' ? speaker : chosen;
    };
    const segments = parsed.segments.map(s => ({ ...s, speaker: rename(s.speaker) }));
    const name = safeName(input.name);

    const frontmatter: Record<string, unknown> = {
        title: `${name} - ${input.label}`,
        type: `Meeting ${input.label}`,
        meeting: name,
    };
    if (noteLink !== null) frontmatter.meeting_note = noteLink;
    frontmatter.date_occurred = input.date;
    frontmatter.transcript_source = input.source;
    if (input.speakersProperty && parsed.speakers.length > 0) {
        frontmatter.speakers = [...new Set(parsed.speakers.map(s => rename(s) ?? s))];
    }
    frontmatter.transcript_id = code;
    // Always private, even beside a published summary.
    frontmatter.publish = false;

    const sections = [
        `---\n${formatFrontmatter(frontmatter)}\n---`,
        `# ${name} - ${input.label}`,
        noteLink !== null ? `Meeting note: ${noteLink}` : null,
        input.source === 'granola' ? '> Speaker names came from Granola and may be wrong.' : null,
        renderTranscriptBlock({ segments, plainText: parsed.plainText }, {
            targetChars: input.paragraphChars,
            includeSpeakers: true,
            timed: parsed.timed,
            nameOnce: input.label !== 'Chat',
            group: input.label !== 'Chat',
        }),
    ].filter((section): section is string => section !== null);
    return `${sections.join('\n\n')}\n`;
}

export async function importMeeting(app: App, input: MeetingImport): Promise<MeetingImportResult> {
    const code = await fingerprint(input.raw);
    const earlier = app.vault.getMarkdownFiles().find(
        file => app.metadataCache.getFileCache(file)?.frontmatter?.transcript_id === code,
    );
    if (earlier !== undefined) return { file: earlier, existing: true };

    const folder = normalizePath(input.folder);
    const target = folder === '/' ? '' : folder;
    await ensureFolder(app, target);
    const path = await uniquePath(
        app.vault, target, outputName(input.name, input.label, input.style), n => ` (part ${n})`,
    );

    const noteLink = input.note === null ? null : `[[${app.metadataCache.fileToLinktext(input.note, path)}]]`;
    const file = await app.vault.create(path, buildMeetingNote(input, code, noteLink));

    if (input.note !== null && input.linkFromNote) {
        const key = input.label.toLowerCase();
        const link = `[[${app.metadataCache.fileToLinktext(file, input.note.path)}]]`;
        await app.fileManager.processFrontMatter(input.note, (frontmatter: Record<string, unknown>) => {
            frontmatter[key] = addLink(frontmatter[key], link);
        });
    }
    return { file, existing: false };
}

/** Keep whatever is there. One link stays a single value; more become a list. */
export function addLink(current: unknown, link: string): unknown {
    if (current === undefined || current === null || current === '') return link;
    const all: unknown[] = Array.isArray(current) ? [...(current as unknown[])] : [current];
    if (!all.includes(link)) all.push(link);
    return all.length === 1 ? all[0] : all;
}

/** Transcripts and chats that belong to a note that was just renamed. */
export function companionsOf(app: App, note: TFile, oldName: string): TFile[] {
    return app.vault.getMarkdownFiles().filter(file => {
        if (file.path === note.path || file.parent?.path !== note.parent?.path) return false;
        if (!file.basename.startsWith(`${oldName} - `) && !file.basename.startsWith(`${oldName}_`)) return false;
        const fm = app.metadataCache.getFileCache(file)?.frontmatter;
        return fm?.transcript_id !== undefined && fm.meeting === oldName && fm.meeting_note !== undefined;
    });
}
