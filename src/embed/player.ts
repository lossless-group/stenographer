// stenographer/src/embed/player.ts
//
// What to play for a link, and the text of a `media` block.
// No Obsidian imports, so it can be tested alone.

export type Player =
    | { kind: 'youtube'; url: string }
    | { kind: 'frame'; src: string; height: number | null }
    | { kind: 'audio'; src: string }
    | { kind: 'video'; src: string };

/** Used only when the link doesn't say what it is. */
export type MediaType = 'audio' | 'video';

export interface EmbedBlock {
    url: string;
    title: string | null;
    by: string | null;
    type: MediaType | null;
    /** A wikilink to the source note. */
    transcript: string | null;
    /** Seconds to start at. */
    start: number;
}

/** Pages on these sites are never a direct recording. */
const KNOWN_HOSTS = ['youtube.com', 'youtube-nocookie.com', 'youtu.be', 'podcasts.apple.com', 'embed.podcasts.apple.com', 'open.spotify.com', 'soundcloud.com', 'vimeo.com', 'player.vimeo.com'];

function webUrl(raw: string): URL | null {
    try {
        const url = new URL(raw.trim());
        return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
    } catch {
        return null;
    }
}

const hostOf = (url: URL): string => url.hostname.toLowerCase().replace(/^(?:www|m|music)\./, '');

export function youtubeId(raw: string): string | null {
    const url = webUrl(raw);
    if (url === null) return null;
    const host = hostOf(url);
    let id: string | null | undefined = null;
    if (host === 'youtu.be') id = url.pathname.split('/')[1];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
        id = url.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1];
    }
    return id !== null && id !== undefined && /^[\w-]{11}$/.test(id) ? id : null;
}

/** "90", "1:30", "1:02:03", "1m30s" → seconds. */
export function parseStart(text: string): number {
    const value = text.trim();
    if (/^\d+(?::\d{1,2}){0,2}$/.test(value)) return value.split(':').reduce((t, p) => t * 60 + Number(p), 0);
    const units = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
    return units === null ? 0 : Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
}

/**
 * Null when the link has no player we know of. The link always wins; `type`
 * only settles a direct link that doesn't end in a file name.
 */
export function playerFor(raw: string, start = 0, type: MediaType | null = null): Player | null {
    const url = webUrl(raw);
    if (url === null) return null;
    const host = hostOf(url);
    const from = start > 0 ? start : parseStart(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '');

    const yt = youtubeId(raw);
    if (yt !== null) return { kind: 'youtube', url: `https://www.youtube.com/watch?v=${yt}${from > 0 ? `&t=${from}` : ''}` };

    if (host === 'podcasts.apple.com' || host === 'embed.podcasts.apple.com') {
        if (!/\/id\d+/.test(url.pathname)) return null;
        const episode = url.searchParams.get('i');
        return {
            kind: 'frame',
            src: `https://embed.podcasts.apple.com${url.pathname}${episode !== null && /^\d+$/.test(episode) ? `?i=${episode}` : ''}`,
            height: episode === null ? 450 : 175,
        };
    }
    if (host === 'open.spotify.com') {
        const match = /^\/(?:intl-[\w-]+\/)?(?:embed\/)?(episode|show)\/(\w+)/.exec(url.pathname);
        if (match === null) return null;
        return { kind: 'frame', src: `https://open.spotify.com/embed/${match[1]}/${match[2]}${from > 0 ? `?t=${from}` : ''}`, height: 152 };
    }
    if (host === 'soundcloud.com') {
        return { kind: 'frame', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.origin + url.pathname)}`, height: 166 };
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const id = /\/(\d+)/.exec(url.pathname)?.[1];
        return id === undefined ? null : { kind: 'frame', src: `https://player.vimeo.com/video/${id}${from > 0 ? `#t=${from}s` : ''}`, height: null };
    }
    if (KNOWN_HOSTS.includes(host)) return null;
    const at = from > 0 ? `#t=${from}` : '';
    if (/\.(?:mp3|m4a|wav|flac|ogg|opus|aac)$/i.test(url.pathname)) return { kind: 'audio', src: url.href.split('#')[0] + at };
    if (/\.(?:mp4|webm|mov|m4v)$/i.test(url.pathname)) return { kind: 'video', src: url.href.split('#')[0] + at };
    return type === null ? null : { kind: type, src: url.href.split('#')[0] + at };
}

/** True when only `type` can decide, so it's worth asking. */
export function needsType(raw: string): boolean {
    const url = webUrl(raw);
    return url !== null && playerFor(raw) === null && playerFor(raw, 0, 'audio') !== null;
}

/** Two links to the same thing get the same key. */
export function mediaKey(raw: string): string {
    const yt = youtubeId(raw);
    if (yt !== null) return `youtube:${yt}`;
    const url = webUrl(raw);
    if (url === null) return raw.trim();
    const apple = /\/id(\d+)/.exec(url.pathname)?.[1];
    if (hostOf(url).endsWith('podcasts.apple.com') && apple !== undefined) return `apple:${apple}:${url.searchParams.get('i') ?? ''}`;
    for (const key of [...url.searchParams.keys()]) if (/^(?:utm_|si$|is$|t$|feature$)/.test(key)) url.searchParams.delete(key);
    return `${hostOf(url)}${url.pathname.replace(/\/$/, '')}${url.search}`;
}

export function parseBlock(source: string): EmbedBlock {
    const block: EmbedBlock = { url: '', type: null, title: null, by: null, transcript: null, start: 0 };
    for (const line of source.split('\n')) {
        const bare = line.trim();
        if (/^https?:\/\//i.test(bare)) {
            block.url = bare;
            continue;
        }
        const match = /^(url|type|title|by|transcript|start):\s*(.+)$/i.exec(bare);
        const value = match?.[2]?.trim();
        if (match === null || value === undefined) continue;
        const key = match[1]?.toLowerCase();
        if (key === 'start') block.start = parseStart(value);
        else if (key === 'url') block.url = value;
        else if (key === 'type') {
            const type = value.toLowerCase();
            block.type = type === 'audio' || type === 'video' ? type : null;
        }
        else if (key === 'title') block.title = value;
        else if (key === 'by') block.by = value;
        else if (key === 'transcript') block.transcript = value;
    }
    return block;
}

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').replace(/`{3,}/g, '').trim();

/**
 * The block, then the source as a real wikilink below it. Obsidian ignores
 * links inside code blocks: no backlink, and renames don't reach them.
 */
export function buildBlock(block: Pick<EmbedBlock, 'url' | 'title' | 'by' | 'transcript'> & { type?: MediaType | null; startText?: string | null }): string {
    const lines = ['```media', `url: ${oneLine(block.url)}`];
    if (block.type != null) lines.push(`type: ${block.type}`);
    if (block.title !== null) lines.push(`title: ${oneLine(block.title)}`);
    if (block.by !== null) lines.push(`by: ${oneLine(block.by)}`);
    if (block.startText != null) lines.push(`start: ${oneLine(block.startText)}`);
    lines.push('```');
    if (block.transcript !== null) lines.push(`Source: ${oneLine(block.transcript)}`);
    return lines.join('\n');
}
