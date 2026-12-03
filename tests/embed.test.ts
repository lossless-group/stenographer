import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBlock, mediaKey, needsType, parseBlock, parseStart, playerFor } from '../src/embed/player';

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
    assert.match(made, /\n```\nSource: \[\[n\]\]$/);
    const body = made.split('\n```')[0]?.split('\n').slice(1).join('\n') ?? '';
    assert.deepEqual(parseBlock(body), { url: 'https://youtu.be/NnTvZWp5Q7o', type: null, title: 'A: b c', by: 'D', transcript: null, start: 0 });
    assert.equal(parseBlock('url: https://a.co\ntranscript: [[n]]').transcript, '[[n]]');
    assert.equal(parseBlock('https://a.co/b.mp3\nstart: 1:02').start, 62);
    assert.equal(parseStart('nope'), 0);
    assert.equal(mediaKey('https://youtu.be/NnTvZWp5Q7o?is=1'), mediaKey('https://www.youtube.com/watch?v=NnTvZWp5Q7o&t=4'));
});

test('type settles only what the link does not', () => {
    const plain = 'https://example.com/4821/listen';
    assert.equal(playerFor(plain), null);
    assert.deepEqual(playerFor(plain, 62, 'audio'), { kind: 'audio', src: `${plain}#t=62` });
    assert.equal(playerFor('https://youtu.be/NnTvZWp5Q7o', 0, 'audio')?.kind, 'youtube');
    assert.equal(playerFor('https://a.co/b.mp3', 0, 'video')?.kind, 'audio');
    assert.equal(playerFor('https://open.spotify.com/user/x', 0, 'audio'), null);
    assert.equal(playerFor('javascript:alert(1)', 0, 'video'), null);
    assert.deepEqual([plain, 'https://a.co/b.mp3', 'https://open.spotify.com/user/x', 'nope'].map(needsType), [true, false, false, false]);
    assert.equal(parseBlock('url: https://a.co\ntype: Audio').type, 'audio');
    assert.equal(parseBlock('url: https://a.co\ntype: podcast').type, null);
    assert.match(buildBlock({ url: plain, type: 'audio', title: null, by: null, transcript: null }), /^```media\nurl: .*\ntype: audio\n```$/);
});
