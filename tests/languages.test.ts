import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLanguage, preferredLanguages } from '../src/utils/languages';
import { fetchTranscript } from '../src/services/supadataService';
import { transcribe } from '../src/services/assemblyAiService';
import { StenographerSettingTab } from '../src/settings/settings-tab';
import { DEFAULT_SETTINGS } from '../src/settings/settings';
import type { StubHandler } from './stubs/obsidian';

type Mode = 'auto' | 'native' | 'generate';

/** Behaves like Supadata: the asked-for track, or else the first one listed. */
function serve(tracks: string[], failSecond = false): URLSearchParams[] {
    const seen: URLSearchParams[] = [];
    const handler: StubHandler = ({ url }) => {
        const q = new URL(url).searchParams;
        seen.push(q);
        if (failSecond && seen.length > 1) return { status: 500, body: '<html>' };
        const ask = q.get('lang');
        const lang = ask !== null && tracks.includes(ask) ? ask : tracks[0];
        return { status: 200, body: { lang, availableLangs: tracks, content: [{ text: 'hi', offset: 0, duration: 1, lang }] } };
    };
    (globalThis as { __requestUrl?: StubHandler }).__requestUrl = handler;
    return seen;
}
const run = (langs: string[], mode: Mode = 'auto') =>
    fetchTranscript('https://youtu.be/x', 'k', { langs, mode, timeoutMs: 1 });

test('empty preference follows Obsidian, with English last', () => {
    assert.deepEqual(preferredLanguages('', 'en'), ['en']);
    assert.deepEqual(preferredLanguages('', 'de'), ['de', 'en']);
    assert.deepEqual(preferredLanguages('es, fr', 'de'), ['es', 'fr', 'en']);
});

test('region and renamed codes match', () => {
    assert.equal(pickLanguage(['en'], ['bn', 'en-GB']), 'en-GB');
    assert.equal(pickLanguage(['pt-BR'], ['pt-PT', 'pt']), 'pt');
    assert.equal(pickLanguage(['he'], ['iw']), 'iw');
    assert.equal(pickLanguage(['en'], ['bn']), null);
});

test('a video whose first track is Bengali still comes back in English', async () => {
    const seen = serve(['bn', 'nl', 'en']);
    assert.equal((await run(['en'])).lang, 'en');
    assert.equal(seen.length, 1);
});

test('en finds en-GB with one captions-only second request', async () => {
    const seen = serve(['bn', 'en-GB']);
    assert.equal((await run(['en'])).lang, 'en-GB');
    assert.deepEqual(seen.map(q => q.get('mode')), ['auto', 'native']);
});

test('no wanted track: keeps what came back, asks once', async () => {
    const seen = serve(['bn', 'nl']);
    assert.equal((await run(['en'])).lang, 'bn');
    assert.equal(seen.length, 1);
});

test('a failed second request keeps the first transcript', async () => {
    serve(['bn', 'en-GB'], true);
    assert.equal((await run(['en'])).lang, 'bn');
});

test('generate never asks twice', async () => {
    const seen = serve(['bn', 'en']);
    await run(['fr', 'en'], 'generate');
    assert.equal(seen.length, 1);
});

test('206 and non-JSON errors are reported, not swallowed', async () => {
    const g = globalThis as { __requestUrl?: StubHandler };
    g.__requestUrl = () => ({ status: 206, body: { error: 'transcript-unavailable' } });
    await assert.rejects(run(['en']), { code: 'TRANSCRIPT_UNAVAILABLE' });
    g.__requestUrl = () => ({ status: 502, body: '<html>' });
    await assert.rejects(run(['en']), { code: 'HTTP_ERROR' });
});

test('AssemblyAI detects the language unless told', async () => {
    const bodies: string[] = [];
    (globalThis as { __requestUrl?: StubHandler }).__requestUrl = ({ body }) => {
        bodies.push(body ?? '');
        return { status: 400, body: { error: 'stop' } };
    };
    for (const lang of [null, 'es']) {
        await assert.rejects(transcribe('https://a/b.mp3', 'k', { diarize: false, lang, timeoutMs: 1 }));
    }
    assert.match(bodies[0] ?? '', /"language_detection":true/);
    assert.match(bodies[1] ?? '', /"language_code":"es"/);
});

test('every setting has a row, and every row a setting', () => {
    const plugin = { settings: { ...DEFAULT_SETTINGS } };
    const tab = new StenographerSettingTab({} as never, plugin as never);
    const keys: string[] = [];
    const walk = (items: unknown[]): void => {
        for (const item of items as Array<{ items?: unknown[]; control?: { key: string } }>) {
            if (item.control) keys.push(item.control.key);
            if (item.items) walk(item.items);
        }
    };
    walk(tab.getSettingDefinitions());
    assert.deepEqual(keys.sort(), Object.keys(DEFAULT_SETTINGS).sort());
});
