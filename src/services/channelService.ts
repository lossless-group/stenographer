// stenographer/src/services/channelService.ts
//
// Who made it: the YouTube channel or the podcast. Both lookups are free and
// need no key. A failure here never stops a transcript.

import { requestUrl } from 'obsidian';
import { parseJson } from '../utils/json';
import { StenographerError, type SourceMetadata } from '../types/stenographer';
import { applePodcastIds } from '../utils/urls';

const asRecord = (value: unknown): Record<string, unknown> =>
    typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
const asString = (value: unknown): string | null => typeof value === 'string' && value.trim() !== '' ? value : null;

async function getJson(url: string): Promise<Record<string, unknown> | null> {
    const response = await requestUrl({ url, method: 'GET', throw: false });
    return response.status === 200 ? asRecord(parseJson(response.text)) : null;
}

/** The channel's page, preferring its @name. Falls back to the id we were given. */
export async function youtubeChannelUrl(videoUrl: string, channelId: string | null): Promise<string | null> {
    const byId = channelId !== null && /^[\w-]+$/.test(channelId) ? `https://www.youtube.com/channel/${channelId}` : null;
    try {
        const data = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl)}`);
        const found = asString(data?.author_url);
        return found !== null && /^https:\/\/(?:www\.)?youtube\.com\//.test(found) ? found : byId;
    } catch (error) {
        console.warn('Stenographer: YouTube channel lookup failed', error);
        return byId;
    }
}

export interface PodcastEpisode {
    audioUrl: string;
    metadata: SourceMetadata;
}

/** Look up an Apple Podcasts episode: its show, its feed, and the recording itself. */
export async function applePodcastEpisode(url: string): Promise<PodcastEpisode> {
    const ids = applePodcastIds(url);
    if (ids === null || ids.episode === null) {
        throw new StenographerError(
            'That link is for a whole show. In Apple Podcasts, share one episode and use that link.',
            'NO_EPISODE',
        );
    }

    let data: Record<string, unknown> | null = null;
    try {
        data = await getJson(
            `https://itunes.apple.com/lookup?id=${ids.show}&country=${ids.country}&entity=podcastEpisode&limit=200`,
        );
    } catch (error) {
        console.error('Stenographer: Apple lookup failed', error);
    }
    if (data === null) throw new StenographerError('Apple Podcasts could not be reached. Try again in a moment.', 'LOOKUP_FAILED');

    const results = (Array.isArray(data.results) ? data.results : []).map(asRecord);
    const show = results.find(entry => entry.kind === 'podcast') ?? {};
    const episode = results.find(entry => String(entry.trackId) === ids.episode);
    const audioUrl = asString(episode?.episodeUrl);
    if (episode === undefined || audioUrl === null) {
        throw new StenographerError(
            'Apple lists only a show\'s latest 200 episodes, and this one isn\'t there. ' +
            'Find the episode\'s audio file link and use that instead.',
            'EPISODE_NOT_LISTED',
        );
    }

    const millis = episode.trackTimeMillis;
    return {
        audioUrl,
        metadata: {
            platform: 'apple_podcasts',
            mediaType: 'audio',
            id: ids.episode,
            url,
            title: asString(episode.trackName),
            description: asString(episode.description),
            authorName: asString(show.collectionName) ?? asString(episode.collectionName),
            authorUsername: null,
            durationSeconds: typeof millis === 'number' ? millis / 1000 : null,
            thumbnailUrl: asString(episode.artworkUrl600) ?? asString(show.artworkUrl600),
            createdAt: asString(episode.releaseDate),
            tags: [],
            channelId: ids.show,
            channelUrl: asString(show.collectionViewUrl)?.split('?')[0] ?? `https://podcasts.apple.com/${ids.country}/podcast/id${ids.show}`,
            feedUrl: asString(show.feedUrl),
        },
    };
}
