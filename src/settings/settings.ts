// stenographer/src/settings/settings.ts

import type { EngineId, SupadataMode } from '../types/stenographer';

export interface StenographerSettings {
    // --- Providers ---
    supadataApiKey: string;
    assemblyAiApiKey: string;

    /** 'auto' routes by URL shape; an explicit engine forces one backend. */
    defaultEngine: 'auto' | EngineId;
    defaultMode: SupadataMode;
    /** Comma-separated language codes, best first. '' follows Obsidian's language. */
    defaultLang: string;
    diarize: boolean;
    jobTimeoutSeconds: number;

    // --- Note creation ---
    transcriptFolder: string;
    datePrefixFilenames: boolean;
    openAfterCreate: boolean;
    /** Write a backlink + source URL into the note that was active on trigger. */
    linkBackFromActiveNote: boolean;
    /** A line of text, or a player that also links to the transcript. */
    linkBackStyle: 'line' | 'player';

    // --- Transcript rendering ---
    /** About how long a paragraph of whole sentences should be. */
    paragraphChars: number;
    includeSpeakers: boolean;

    // --- Meetings ---
    /** Replaces "Me" in pasted transcripts. */
    yourName: string;
    /** Where meetings go when not started from a note. Remembers the last one used. */
    meetingFolder: string;
    /** Write the list of speakers into frontmatter. */
    meetingSpeakersProperty: boolean;

    // --- Frontmatter field names ---
    /**
     * Write the source URL under a platform-specific key (`youtube_url`,
     * `apple_podcasts_url`, …) instead of the generic source field.
     */
    platformSpecificUrlField: boolean;
    /**
     * Write the provider's own tags into frontmatter. Off by default —
     * provider tags are SEO keywords chosen by the uploader, not vocabulary
     * from your vault, and they pollute a tag namespace you curate by hand.
     */
    includeProviderTags: boolean;
    /** Write the provider's description as a blockquote under the title. */
    includeDescription: boolean;
    titleFieldName: string;
    sourceFieldName: string;
    channelFieldName: string;
    publishedFieldName: string;
    durationFieldName: string;
    thumbnailFieldName: string;
    platformFieldName: string;
    languageFieldName: string;
    youtubeUrlFieldName: string;
    youtubeChannelFieldName: string;
    applePodcastEpisodeFieldName: string;
    applePodcastShowFieldName: string;
    podcastFeedFieldName: string;
    spotifyUrlFieldName: string;
    transcribedDateFieldName: string;
    engineFieldName: string;
}

export const DEFAULT_SETTINGS: StenographerSettings = {
    supadataApiKey: '',
    assemblyAiApiKey: '',

    defaultEngine: 'auto',
    defaultMode: 'auto',
    defaultLang: '',
    diarize: true,
    jobTimeoutSeconds: 600,

    transcriptFolder: 'Transcripts',
    datePrefixFilenames: false,
    openAfterCreate: true,
    linkBackFromActiveNote: true,
    linkBackStyle: 'line',

    paragraphChars: 400,
    includeSpeakers: true,

    yourName: '',
    meetingFolder: 'Meetings',
    meetingSpeakersProperty: false,

    platformSpecificUrlField: true,
    includeProviderTags: false,
    includeDescription: true,
    titleFieldName: 'title',
    sourceFieldName: 'source',
    channelFieldName: 'channel',
    publishedFieldName: 'date_published',
    durationFieldName: 'duration_seconds',
    thumbnailFieldName: 'thumbnail',
    platformFieldName: 'platform',
    languageFieldName: 'language',
    youtubeUrlFieldName: 'youtube_url',
    youtubeChannelFieldName: 'youtube_channel_url',
    applePodcastEpisodeFieldName: 'apple_podcast_url',
    applePodcastShowFieldName: 'apple_podcast_channel_url',
    podcastFeedFieldName: '',
    spotifyUrlFieldName: 'spotify_url',
    transcribedDateFieldName: 'date_transcribed',
    engineFieldName: 'transcript_engine',
};
