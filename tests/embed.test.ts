import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlock, mediaKey, parseBlock, parseStart, playerFor } from '../src/embed/player';

test('players', () => {
    const id = 'NnTvZWp5Q7o';
    for (const u of [`https://youtu.be/${id}?is=x`, `https://www.youtube.com/watch?v=${id}`, `https://youtube.com/shorts/${id}`, `https://m.youtube.com/live/${id}`]) {
        assert.deepEqual(playerFor(u), { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}` });
    }
    assert.deepEqual(playerFor(`https://youtu.be/${id}?t=1m30s`), { kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}&t=90` });
    assert.deepEqual(playerFor('https://podcasts.apple.com/us/podcast/x/id1636560953?i=1000576109024'),
        { kind: 'frame', src: 'https://embed.podcasts.apple.com/us/podcast/x/id1636560953?i=1000576109024', height: 175 });
    assert.deepEqual(playerFor('https://open.spotify.com/intl-de/episode/7makk4oTQel546B0PZlDM5?si=1'),
        { kind: 'frame', src: 'https://open.spotify.com/embed/episode/7makk4oTQel546B0PZlDM5', height: 152 });
    assert.deepEqual(playerFor('https://a.co/b.mp3?x=1', 62), { kind: 'audio', src: 'https://a.co/b.mp3?x=1#t=62' });
    for (const bad of ['javascript:alert(1)', 'https://example.com/', 'https://youtube.com/watch?v=bad', 'file:///a.mp3']) assert.equal(playerFor(bad), null);
});

test('block round trip', () => {
    const made = buildBlock({ url: 'https://youtu.be/NnTvZWp5Q7o', title: 'A: ```b\nc', by: 'D', transcript: '[[n]]' });
    const body = made.split('\n').slice(1, -1).join('\n');
    assert.deepEqual(parseBlock(body), { url: 'https://youtu.be/NnTvZWp5Q7o', title: 'A: b c', by: 'D', transcript: '[[n]]', start: 0 });
    assert.equal(parseBlock('https://a.co/b.mp3\nstart: 1:02').start, 62);
    assert.equal(parseStart('nope'), 0);
    assert.equal(mediaKey('https://youtu.be/NnTvZWp5Q7o?is=1'), mediaKey('https://www.youtube.com/watch?v=NnTvZWp5Q7o&t=4'));
});
