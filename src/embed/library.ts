// stenographer/src/embed/library.ts
//
// Finds the notes that were transcribed from a link.

import type { App, TFile } from 'obsidian';
import type { StenographerSettings } from '../settings/settings';

export interface LibraryItem {
    file: TFile;
    url: string;
    title: string;
    by: string | null;
}

const text = (value: unknown): string | null => typeof value === 'string' && value.trim() !== '' ? value : null;

/** Every transcript note that came from a link. */
export function library(app: App, settings: StenographerSettings): LibraryItem[] {
    const items: LibraryItem[] = [];
    for (const file of app.vault.getMarkdownFiles()) {
        const fm: Record<string, unknown> | undefined = app.metadataCache.getFileCache(file)?.frontmatter;
        if (fm === undefined || fm[settings.engineFieldName] === undefined) continue;
        const isLink = (name: string): boolean => /^https?:/.test(text(fm[name]) ?? '');
        const named = [
            settings.youtubeUrlFieldName, settings.applePodcastEpisodeFieldName, settings.spotifyUrlFieldName,
            settings.sourceFieldName, 'youtube_url', 'apple_podcast_url', 'apple_podcasts_url', 'spotify_url',
        ];
        // Older notes and other sites: any `…_url` that isn't about who made it.
        const skip = [
            settings.youtubeChannelFieldName, settings.applePodcastShowFieldName,
            settings.podcastFeedFieldName, settings.thumbnailFieldName,
        ];
        const key = named.find(isLink) ?? Object.keys(fm).find(name =>
            name.endsWith('_url') && !skip.includes(name) && !/channel|publisher|image|thumbnail|feed|rss/.test(name) && isLink(name));
        const url = key === undefined ? null : text(fm[key]);
        if (url === null) continue;
        items.push({ file, url, title: text(fm[settings.titleFieldName]) ?? file.basename, by: text(fm[settings.channelFieldName]) });
    }
    return items.sort((a, b) => b.file.stat.mtime - a.file.stat.mtime);
}
