// stenographer/src/settings/settings-tab.ts

import { PluginSettingTab, type App, type SettingDefinition, type SettingDefinitionItem } from 'obsidian';
import type StenographerPlugin from '../../main';
import { DEFAULT_SETTINGS, type StenographerSettings } from './settings';

type SettingKey = keyof StenographerSettings;

function isSettingKey(key: string): key is SettingKey {
    return Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key);
}

type FieldRow = readonly [name: string, desc: string, key: SettingKey];

/** Frontmatter keys written into each note. An emptied one is not written, except the required ones. */
const FIELD_ROWS: readonly FieldRow[] = [
    ['Title', 'Video or episode title. Required.', 'titleFieldName'],
    ['Link, other sites', 'Used when the site is not recognized, or when naming by site is off. Required.', 'sourceFieldName'],
    ['Channel or show name', 'Who made it.', 'channelFieldName'],
    ['Date published', '', 'publishedFieldName'],
    ['Duration', 'Running time in seconds.', 'durationFieldName'],
    ['Thumbnail', 'Link to the picture.', 'thumbnailFieldName'],
    ['Platform', 'Such as youtube.', 'platformFieldName'],
    ['Language', 'Such as en.', 'languageFieldName'],
    ['Date transcribed', '', 'transcribedDateFieldName'],
    ['Transcript engine', 'Which service made it. Required.', 'engineFieldName'],
];
const YOUTUBE_ROWS: readonly FieldRow[] = [
    ['YouTube video link', '', 'youtubeUrlFieldName'],
    ['YouTube channel link', '', 'youtubeChannelFieldName'],
];
const PODCAST_ROWS: readonly FieldRow[] = [
    ['Apple Podcasts episode link', '', 'applePodcastEpisodeFieldName'],
    ['Apple Podcasts show link', '', 'applePodcastShowFieldName'],
    ['Podcast feed link', 'Off until you name it, such as podcast_rss_url.', 'podcastFeedFieldName'],
    ['Spotify link', '', 'spotifyUrlFieldName'],
];

const FIELD_KEYS = new Set<SettingKey>([...FIELD_ROWS, ...YOUTUBE_ROWS, ...PODCAST_ROWS].map(([, , key]) => key));
/** A note can't be found again without these. */
const REQUIRED_KEYS = new Set<SettingKey>(['titleFieldName', 'sourceFieldName', 'engineFieldName']);

/**
 * Declarative settings tab (Obsidian 1.13+). Obsidian renders these
 * definitions and indexes every row for settings search.
 */
export class StenographerSettingTab extends PluginSettingTab {
    plugin: StenographerPlugin;

    constructor(app: App, plugin: StenographerPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    getControlValue(key: string): unknown {
        return isSettingKey(key) ? this.plugin.settings[key] : undefined;
    }

    async setControlValue(key: string, value: unknown): Promise<void> {
        if (!isSettingKey(key)) return;
        const settings = this.plugin.settings as unknown as Record<SettingKey, unknown>;
        const fallback = DEFAULT_SETTINGS[key];

        if (typeof fallback === 'number') {
            if (typeof value !== 'number' || !Number.isFinite(value)) return;
            settings[key] = value;
        } else if (typeof fallback === 'boolean') {
            settings[key] = value === true;
        } else {
            let text = typeof value === 'string' ? value.trim() : '';
            // A property name can't hold a colon or a line break.
            if (FIELD_KEYS.has(key)) text = text.replace(/[:\n\r#"']/g, '').trim();
            settings[key] = REQUIRED_KEYS.has(key) && text === '' ? fallback : text;
        }
        await this.plugin.saveSettings();
        // The missing-key row depends on the keys; this keeps focus while typing.
        if (key === 'supadataApiKey' || key === 'assemblyAiApiKey') this.refreshDomState();
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        const rows = (fields: readonly FieldRow[]): SettingDefinition[] => fields.map(([name, desc, key]) => ({
            name,
            desc,
            control: { type: 'text', key, placeholder: REQUIRED_KEYS.has(key) ? DEFAULT_SETTINGS[key] as string : 'Not written' },
        }));

        return [
            {
                name: 'No API key yet',
                desc: 'Add a Supadata key to get started. It covers YouTube.',
                visible: () =>
                    this.plugin.settings.supadataApiKey === '' &&
                    this.plugin.settings.assemblyAiApiKey === '',
            },
            {
                name: 'Preferred languages',
                desc: 'Caption languages to look for, best first, such as "en" or "es, en". Leave empty to use the language Obsidian is set to.',
                control: { type: 'text', key: 'defaultLang', placeholder: 'Same as Obsidian' },
            },
            {
                type: 'group',
                heading: 'Supadata: YouTube and social video',
                items: [
                    {
                        name: 'Supadata API key',
                        desc: 'Reads YouTube, TikTok, Instagram, X, and Facebook links. Get a key at https://supadata.ai/',
                        control: { type: 'text', key: 'supadataApiKey', placeholder: 'Enter your API key' },
                    },
                    {
                        name: 'Transcript mode',
                        desc: 'Existing captions cost 1 Supadata credit. A new transcript costs 2 credits a minute.',
                        control: {
                            type: 'dropdown',
                            key: 'defaultMode',
                            options: {
                                auto: 'Captions if there are any, otherwise transcribe',
                                native: 'Existing captions only',
                                generate: 'Always transcribe',
                            },
                        },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'AssemblyAI: podcasts and audio files',
                items: [
                    {
                        name: 'AssemblyAI API key',
                        desc: 'Optional. Labels who is speaking, but needs a direct link to an audio file. Get a key at https://www.assemblyai.com/',
                        control: { type: 'text', key: 'assemblyAiApiKey', placeholder: 'Optional' },
                    },
                    {
                        name: 'Identify speakers',
                        desc: 'Ask AssemblyAI to work out who is speaking.',
                        control: { type: 'toggle', key: 'diarize' },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'Routing',
                items: [
                    {
                        name: 'Default engine',
                        desc: 'Choosing by link type sends video pages to Supadata, and audio files to AssemblyAI when it has a key.',
                        control: {
                            type: 'dropdown',
                            key: 'defaultEngine',
                            options: {
                                auto: 'Choose by link type',
                                supadata: 'Always Supadata',
                                assemblyai: 'Always AssemblyAI',
                            },
                        },
                    },
                    {
                        name: 'Time limit in seconds',
                        desc: 'How long to wait for a long recording. Podcasts of several hours need more.',
                        control: { type: 'slider', key: 'jobTimeoutSeconds', min: 60, max: 3600, step: 60 },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'New notes',
                items: [
                    {
                        name: 'Transcript folder',
                        desc: 'Where new notes go. Created if it is missing.',
                        control: { type: 'folder', key: 'transcriptFolder', placeholder: DEFAULT_SETTINGS.transcriptFolder },
                    },
                    {
                        name: 'Start filenames with the date',
                        control: { type: 'toggle', key: 'datePrefixFilenames' },
                    },
                    {
                        name: 'Open the note when it is ready',
                        control: { type: 'toggle', key: 'openAfterCreate' },
                    },
                    {
                        name: 'Link back from the note you were in',
                        desc: 'Adds a link to the transcript and the original URL at the end of that note.',
                        control: { type: 'toggle', key: 'linkBackFromActiveNote' },
                    },
                    {
                        name: 'Style of that link',
                        desc: 'A player shows only in Obsidian. Other apps and websites show it as code.',
                        control: {
                            type: 'dropdown',
                            key: 'linkBackStyle',
                            options: { line: 'A line of text', player: 'A player with a source link' },
                        },
                    },
                    {
                        name: 'Include the description',
                        desc: 'Adds the video or episode description under the title. On YouTube this is often a wall of sponsor links.',
                        control: { type: 'toggle', key: 'includeDescription' },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'Transcript text',
                items: [
                    {
                        name: 'Characters per paragraph',
                        desc: 'Captions are joined into whole sentences, in paragraphs of about this length. A new speaker always starts a new paragraph.',
                        control: { type: 'slider', key: 'paragraphChars', min: 80, max: 1000, step: 20 },
                    },
                    {
                        name: 'Show speaker labels',
                        control: { type: 'toggle', key: 'includeSpeakers' },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'Meetings',
                items: [
                    {
                        name: 'Your name',
                        desc: 'Replaces "Me" in transcripts pasted from Granola.',
                        control: { type: 'text', key: 'yourName', placeholder: 'Me' },
                    },
                    {
                        name: 'Meeting folder',
                        desc: 'Used when you don\'t start from a note. Changes to the last folder you used.',
                        control: { type: 'folder', key: 'meetingFolder', placeholder: DEFAULT_SETTINGS.meetingFolder },
                    },
                    {
                        name: 'List speakers in frontmatter',
                        control: { type: 'toggle', key: 'meetingSpeakersProperty' },
                    },
                ],
            },
            {
                type: 'group',
                heading: 'Property names',
                items: [
                    {
                        name: 'Name the link by its site',
                        desc: 'Uses the names below for YouTube, Apple Podcasts, and Spotify. Other sites get soundcloud_url, vimeo_url, and so on.',
                        control: { type: 'toggle', key: 'platformSpecificUrlField' },
                    },
                    {
                        name: 'Include the uploader\'s tags',
                        desc: 'Off by default, because these are search keywords rather than your own tags.',
                        control: { type: 'toggle', key: 'includeProviderTags' },
                    },
                    ...rows(FIELD_ROWS),
                ],
            },
            {
                type: 'group',
                heading: 'Property names: YouTube',
                items: rows(YOUTUBE_ROWS),
            },
            {
                type: 'group',
                heading: 'Property names: podcasts',
                items: rows(PODCAST_ROWS),
            },
        ];
    }
}
