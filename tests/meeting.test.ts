import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { looksLikeAttendance, parseDate, parseMeeting } from '../src/meeting/parse';
import { labeledName, readMeetingName, withDate } from '../src/meeting/names';
import { addLink, buildMeetingNote, importMeeting, outputName, type MeetingImport } from '../src/meeting/importMeeting';
import { groupSegments, renderTranscriptBlock } from '../src/transcript/lfm';

const GRANOLA = `Meeting Title: 2026-11-17 Call with Acme
Date: Nov 17, 2026
Meeting participants: Jane Doe

Transcript:
Sam Lee: How was your
Me: Good, thanks.
Them: See https://x.com: it works.
still talking
`;
const ZOOM = '\uFEFFWEBVTT\r\n\r\n1\r\n00:00:00.000 --> 00:00:02.000\r\nSam Lee | 17: Hello there.\r\n\r\n2\r\n00:00:02.000 --> 00:00:04.000\r\nSam Lee | 17: More: words\r\n\r\n3\r\n01:00:05.000 --> 01:00:06.000\r\nJo: Bye.\r\n';

const input = (raw: string, over: Partial<MeetingImport> = {}): MeetingImport => ({
    raw, parsed: parseMeeting(raw), name: '2026-11-17 Call with Acme', style: 'vault', label: 'Transcript', source: 'granola',
    date: '2026-11-17', folder: 'M', note: null, linkFromNote: true, speakerNames: {}, speakersProperty: false, paragraphChars: 400, ...over,
});
const words = (s: string): string[] => s.split(/\s+/).filter(Boolean);

test('granola paste', () => {
    const p = parseMeeting(GRANOLA);
    assert.deepEqual([p.source, p.title, p.date, p.timed], ['granola', '2026-11-17 Call with Acme', '2026-11-17', false]);
    assert.deepEqual(p.speakers, ['Sam Lee', 'Me', 'Them']);
    assert.equal(p.segments[2]?.text, 'See https://x.com: it works. still talking');
    const note = buildMeetingNote(input(GRANOLA, { speakerNames: { Me: 'Jane Doe' } }), 'c', '[[n]]');
    assert.match(note, /\*\*Jane Doe\*\*: Good, thanks\./);
    assert.doesNotMatch(note, /\[00:00\]/);
    assert.match(note, /publish: false/);
    assert.match(note, /may be wrong/);
});

test('zoom vtt', () => {
    const p = parseMeeting(ZOOM);
    assert.deepEqual([p.source, p.timed, p.segments.length], ['zoom', true, 3]);
    assert.deepEqual(p.speakers, ['Sam Lee | 17', 'Jo']);
    assert.equal(p.segments[1]?.text, 'More: words');
    const note = buildMeetingNote(input(ZOOM, { source: 'zoom' }), 'c', null);
    assert.match(note, /\[00:00\] \*\*Sam Lee \| 17\*\*: Hello there\. More: words\n\n\[01:00:05\] \*\*Jo\*\*: Bye\./);
});

test('teams voice tags, srt, and unlabeled captions', () => {
    const t = parseMeeting('WEBVTT\n\na/1-0\n00:00:01.000 --> 00:00:02.000\n<v Jane Doe>Hi &amp; bye</v>\n\n00:02.000 --> 00:03.000\n<v Sam>one</v><v Jane Doe>two</v> three');
    assert.deepEqual(t.segments.map(s => [s.speaker, s.text]), [['Jane Doe', 'Hi & bye'], ['Sam', 'one'], ['Jane Doe', 'two'], [null, 'three']]);
    const s = parseMeeting('1\n00:00:01,000 --> 00:00:02,000\nThe thing: this works\n2\n00:00:02,000 --> 00:00:03,000\nok\n\n3\n00:00:03,000 --> 00:00:04,000\nfine');
    assert.deepEqual(s.segments.map(x => x.text), ['The thing: this works', 'ok', 'fine']);
    assert.deepEqual(s.speakers, []);
});

test('zoom chat keeps each message', () => {
    const raw = '00:50:59\tSam Lee:\thttps://x.com/\r\n00:55:04\tJo | 17:\tone\r\nmore\r\n00:55:05\tJo | 17:\ttwo <img src=x>\r\n';
    const p = parseMeeting(raw);
    assert.deepEqual([p.label, p.segments.length, p.segments[1]?.text], ['Chat', 3, 'one more']);
    const note = buildMeetingNote(input(raw, { label: 'Chat', source: 'zoom' }), 'c', null);
    assert.match(note, /\[50:59\] \*\*Sam Lee\*\*: https/);
    assert.match(note, /two \\<img/);
});

test('unrecognized text is kept, attendance is refused', () => {
    assert.equal(parseMeeting('just some words\nand more').plainText, 'just some words\nand more');
    assert.equal(looksLikeAttendance('\uFEFF"First name","Last name","Email"\na,b,c'), true);
    assert.equal(looksLikeAttendance(GRANOLA), false);
});

test('names', () => {
    assert.deepEqual(readMeetingName('2026-11-19_Team-Session_Transcript'), { name: '2026-11-19_Team-Session', date: '2026-11-19', style: 'underscore' });
    assert.deepEqual(readMeetingName('2026-11-17 Call with Acme - Summary').name, '2026-11-17 Call with Acme');
    assert.equal(readMeetingName('GMT20261119-195733_Recording').date?.slice(0, 7), '2026-11');
    assert.equal(withDate('2026-11-17 Call', '2026-11-17', 'vault'), '2026-11-17 Call');
    assert.equal(withDate('Call', '2026-11-17', 'vault'), '2026-11-17 Call');
    assert.equal(labeledName('a', 'Transcript', 'underscore'), 'a_Transcript');
    assert.equal(outputName('2026-11-17 A | B: c', 'Transcript', 'vault'), '2026-11-17 A B c - Transcript');
    assert.equal(parseDate('30 November 2026'), '2026-11-30');
    assert.equal(parseDate('2026-02-31'), null);
});

test('links add up without losing any', () => {
    assert.equal(addLink(undefined, 'a'), 'a');
    assert.equal(addLink('a', 'a'), 'a');
    assert.deepEqual(addLink('a', 'b'), ['a', 'b']);
    assert.deepEqual(addLink(['a'], 'b'), ['a', 'b']);
});

/** A small stand-in for a vault. */
function fakeApp() {
    const files = new Map<string, { path: string; text: string; fm: Record<string, unknown> }>();
    const add = (path: string, text = '') => {
        const basename = path.split('/').pop()?.replace(/\.md$/, '') ?? '';
        const file = { path, basename, text, fm: {} as Record<string, unknown>, name: `${basename}.md` };
        const id = /transcript_id: "(.*)"/.exec(text)?.[1];
        if (id !== undefined) file.fm.transcript_id = id;
        files.set(path, file);
        return file;
    };
    const app = {
        vault: {
            getMarkdownFiles: () => [...files.values()],
            getAbstractFileByPath: (p: string) => files.get(p) ?? (p === 'M' ? {} : null),
            adapter: { exists: async (p: string) => files.has(p) },
            createFolder: async () => undefined,
            create: async (p: string, t: string) => { assert.equal(files.has(p), false); return add(p, t); },
        },
        metadataCache: {
            getFileCache: (f: { fm: unknown }) => ({ frontmatter: f.fm }),
            fileToLinktext: (f: { basename: string }) => f.basename,
        },
        fileManager: { processFrontMatter: async (f: { fm: Record<string, unknown> }, fn: (x: Record<string, unknown>) => void) => { fn(f.fm); } },
    };
    return { app: app as never, files, add };
}

test('import links both ways, never overwrites, and spots repeats', async () => {
    const { app, files, add } = fakeApp();
    const note = add('M/2026-11-17 Call with Acme.md', 'mine');
    const one = await importMeeting(app, input(GRANOLA, { note: note as never }));
    assert.equal(one.file.path, 'M/2026-11-17 Call with Acme - Transcript.md');
    assert.equal(note.fm.transcript, '[[2026-11-17 Call with Acme - Transcript]]');
    assert.equal(note.text, 'mine');
    assert.match(files.get(one.file.path)?.text ?? '', /meeting_note: "\[\[2026-11-17 Call with Acme\]\]"/);
    assert.equal((await importMeeting(app, input(GRANOLA.replace(/\n/g, '\r\n')))).existing, true);
    const two = await importMeeting(app, input(`${GRANOLA}Me: extra`, { note: note as never }));
    assert.equal(two.file.path, 'M/2026-11-17 Call with Acme - Transcript (part 2).md');
    assert.equal((note.fm.transcript as string[]).length, 2);
});

test('paragraphs are whole sentences and keep every word', () => {
    const seg = (offsetMs: number, text: string, speaker: string | null = null) => ({ offsetMs, durationMs: 1000, text, speaker });
    const out = groupSegments([seg(0, 'One is here. Two'), seg(1000, 'is 3.5 for Dr. Lee. Three'), seg(2000, 'ends.')], 30);
    assert.deepEqual(out.map(s => s.text), ['One is here.', 'Two is 3.5 for Dr. Lee.', 'Three ends.']);
    assert.ok((out[1]?.offsetMs ?? 0) > 700 && (out[1]?.offsetMs ?? 0) < 1000);
    const raw = Array.from({ length: 200 }, (_, i) => seg(i * 1000, `word${i} and more`));
    const long = groupSegments(raw, 100);
    assert.ok(long.every(s => s.text.length <= 210) && long.length > 10);
    assert.deepEqual(words(long.map(s => s.text).join(' ')), words(raw.map(s => s.text).join(' ')));
    assert.deepEqual(groupSegments([seg(0, '你好。再见。')], 3).map(s => s.text), ['你好。', '再见。']);
    assert.equal(groupSegments([seg(0, 'a', 'X'), seg(1, 'b', 'Y')], 400).length, 2);
    assert.equal(renderTranscriptBlock({ segments: [], plainText: ':::\nx' }, { targetChars: 9, includeSpeakers: true }), ':::transcript\n\\:::\nx\n:::');
});

// Real calls, kept out of git. Skipped where they don't exist.
for (const [file, count, spoken, people] of [['granola-sample.txt', 120, 5431, 5], ['zoom-sample.vtt', 530, 9632, 8]] as const) {
    const path = `context-v/extra/${file}`;
    test(`private sample: ${file}`, { skip: !existsSync(path) }, () => {
        const p = parseMeeting(readFileSync(path, 'utf8'));
        assert.equal(p.segments.length, count);
        assert.equal(p.speakers.length, people);
        const total = p.words + (file.startsWith('granola') ? p.segments.reduce((n, s) => n + words(s.speaker ?? '').length, 0) : 0);
        assert.equal(total, spoken);
        const out = groupSegments(p.segments, 400);
        assert.deepEqual(words(out.map(s => s.text).join(' ')), words(p.segments.map(s => s.text).join(' ')));
        console.log(file, out.length, 'paragraphs, longest', Math.max(...out.map(s => s.text.length)));
    });
}
