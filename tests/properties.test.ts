import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFrontmatter } from '../src/services/pipeline';
import { applePodcastEpisode, youtubeChannelUrl } from '../src/services/channelService';
import { chooseEngine } from '../src/utils/urls';
import { DEFAULT_SETTINGS } from '../src/settings/settings';
import type { StubHandler } from './stubs/obsidian';

const serve = (handler: StubHandler): void => { (globalThis as { __requestUrl?: StubHandler }).__requestUrl = handler; };
const yt = 'https://youtu.be/ZtbriAhl2UU';
const apple = 'https://podcasts.apple.com/gb/podcast/x/id163?i=1000';
const transcript = { engine: 'supadata' as const, lang: 'en', availableLangs: [], segments: [], plainText: 'x' };

test('YouTube channel link', async () => {
    serve(() => ({ status: 200, body: { author_url: 'https://www.youtube.com/@Name' } }));
    assert.equal(await youtubeChannelUrl(yt, 'UC1'), 'https://www.youtube.com/@Name');
    serve(() => ({ status: 401, body: 'Unauthorized' }));
    assert.equal(await youtubeChannelUrl(yt, 'UC1'), 'https://www.youtube.com/channel/UC1');
    assert.equal(await youtubeChannelUrl(yt, null), null);
    serve(() => { throw new Error('offline'); });
    assert.equal(await youtubeChannelUrl(yt, 'UC1'), 'https://www.youtube.com/channel/UC1');
});

test('Apple Podcasts episode', async () => {
    let asked = '';
    serve(({ url }) => {
        asked = url;
        return { status: 200, body: { results: [
            { kind: 'podcast', collectionName: 'Show', collectionViewUrl: 'https://podcasts.apple.com/gb/podcast/x/id163?uo=4', feedUrl: 'https://f/rss' },
            { trackId: 1000, trackName: 'Ep', episodeUrl: 'https://a/b.mp3', trackTimeMillis: 2215000, releaseDate: '2022-08-15T10:00:00Z' },
        ] } };
    });
    const { audioUrl, metadata } = await applePodcastEpisode(apple);
    assert.match(asked, /id=163&country=gb/);
    assert.equal(audioUrl, 'https://a/b.mp3');
    const fm = buildFrontmatter({ ...DEFAULT_SETTINGS, podcastFeedFieldName: 'rss' }, apple, metadata, transcript, null);
    assert.equal(fm.apple_podcast_url, apple);
    assert.equal(fm.apple_podcast_channel_url, 'https://podcasts.apple.com/gb/podcast/x/id163');
    assert.deepEqual([fm.rss, fm.channel, fm.duration_seconds, fm.date_published], ['https://f/rss', 'Show', 2215, '2022-08-15']);
    await assert.rejects(applePodcastEpisode('https://podcasts.apple.com/gb/podcast/x/id163'), /one episode/);
    await assert.rejects(applePodcastEpisode(apple.replace('1000', '9')), /latest 200/);
    assert.equal(chooseEngine(apple, { supadata: true, assemblyai: true }), 'assemblyai');
});

test('names come from settings, and an empty one is not written', () => {
    const s = { ...DEFAULT_SETTINGS, youtubeUrlFieldName: 'video', youtubeChannelFieldName: 'youtube_url_channel', platformFieldName: '', languageFieldName: '', transcribedDateFieldName: '' };
    const fm = buildFrontmatter(s, yt, null, transcript, 'https://c');
    assert.deepEqual(Object.keys(fm), ['title', 'video', 'youtube_url_channel', 'transcript_engine']);
    assert.ok('source' in buildFrontmatter({ ...s, youtubeUrlFieldName: '' }, yt, null, transcript, null));
    assert.ok('vimeo_url' in buildFrontmatter(s, 'https://vimeo.com/1', null, transcript, null));
});
