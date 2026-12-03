// stenographer/src/services/pipeline.ts
//
// The one path from "a URL" to "a note in the vault". The modal collects
// intent; this module does the work; main.ts wires commands to it. Keeping the
// orchestration here means the modal never touches an API and the services
// never touch the vault.

import { Notice, normalizePath, type App, type TFile } from 'obsidian';
import {
    StenographerError,
    type EngineId,
    type SourceMetadata,
    type TranscribeRequest,
    type TranscriptResult,
} from '../types/stenographer';
import type { StenographerSettings } from '../settings/settings';
import { formatFrontmatter } from '../utils/yamlFrontmatter';
import { slugifyTitle, todayPrefix, uniquePath } from '../utils/filename';
import { chooseEngine, detectPlatform, normalizeUrl, applePodcastIds, sourceUrlFieldName } from '../utils/urls';
import { languageName, pickLanguage } from '../utils/languages';
import { renderTranscriptBlock } from '../transcript/lfm';
import { buildBlock, youtubeId } from '../embed/player';
import { applePodcastEpisode, youtubeChannelUrl } from './channelService';
import * as supadata from './supadataService';
import * as assemblyai from './assemblyAiService';

export interface PipelineResult {
    file: TFile;
    metadata: SourceMetadata | null;
    transcript: TranscriptResult;
}

/**
 * Run a transcription request end to end.
 *
 * `activeFile` is whatever note the user triggered from — used only for the
 * optional back-link, and tolerated as null when the command ran with no note
 * open.
 */
export async function runTranscription(
    app: App,
    settings: StenographerSettings,
    request: TranscribeRequest,
    activeFile: TFile | null,
): Promise<PipelineResult> {
    const url = normalizeUrl(request.url);
    if (url === null) {
        throw new StenographerError(`"${request.url}" is not a URL Stenographer can read.`, 'BAD_URL');
    }

    const progress = new Notice('Stenographer: starting…', 0);
    const report = (message: string): void => {
        progress.setMessage(`Stenographer: ${message}`);
    };

    try {
        // Metadata first — it names the file, so a failure here is survivable
        // but the result is a less useful note. Only Supadata provides it.
        let metadata: SourceMetadata | null = null;
        // What the engine is sent. Differs from `url` for a podcast episode.
        let mediaUrl = url;
        if (applePodcastIds(url) !== null) {
            report('looking up the episode…');
            const episode = await applePodcastEpisode(url);
            metadata = episode.metadata;
            mediaUrl = episode.audioUrl;
        } else if (settings.supadataApiKey !== '') {
            report('fetching metadata…');
            metadata = await supadata.fetchMetadata(url, settings.supadataApiKey);
        }

        report('requesting transcript…');
        const transcript = await fetchTranscript(settings, request, mediaUrl, report);

        if (transcript.segments.length === 0 && (transcript.plainText ?? '') === '') {
            throw new StenographerError(
                'The provider returned an empty transcript. The media may have no speech, ' +
                'or captions may be disabled — try mode "generate".',
                'EMPTY_TRANSCRIPT',
            );
        }

        const channelUrl = youtubeId(url) !== null && settings.youtubeChannelFieldName !== ''
            ? await youtubeChannelUrl(url, metadata?.channelId ?? null)
            : null;

        report('writing note…');
        const file = await writeNote(app, settings, url, metadata, transcript, channelUrl);

        if (settings.linkBackFromActiveNote && activeFile?.extension === 'md' && activeFile.path !== file.path) {
            await appendBackLink(app, settings, activeFile, file, url, metadata);
        }

        if (settings.openAfterCreate) {
            await app.workspace.getLeaf(false).openFile(file);
        }

        progress.hide();
        const lineCount = transcript.segments.length;
        new Notice(
            `Stenographer: ${file.basename} — ${lineCount > 0 ? `${lineCount} timed segments` : 'untimed transcript'} via ${transcript.engine}.`,
        );

        warnIfUnexpectedLanguage(request, transcript);

        return { file, metadata, transcript };
    } catch (error) {
        progress.hide();
        throw error;
    }
}

/** Say so when captions came back in a language nobody asked for. */
function warnIfUnexpectedLanguage(request: TranscribeRequest, transcript: TranscriptResult): void {
    if (transcript.engine !== 'supadata' || request.mode === 'generate') return;
    if (transcript.lang === null || pickLanguage(request.langs, [transcript.lang]) !== null) return;

    const others = transcript.availableLangs.filter(code => code !== transcript.lang);
    const listed = others.length > 0 ? ` Also available: ${others.join(', ')}.` : '';
    new Notice(
        `Stenographer: this transcript is in ${languageName(transcript.lang)}. ` +
        `No captions were found in ${request.langs.map(languageName).join(' or ')}.${listed}`,
        15000,
    );
}

/** Resolve the engine and delegate. */
async function fetchTranscript(
    settings: StenographerSettings,
    request: TranscribeRequest,
    url: string,
    report: (message: string) => void,
): Promise<TranscriptResult> {
    const timeoutMs = settings.jobTimeoutSeconds * 1000;

    if (request.engine === 'assemblyai') {
        // Guard the one routing mistake that produces a confusing provider
        // error rather than an actionable one.
        if (detectPlatform(url) !== null) {
            throw new StenographerError(
                'AssemblyAI cannot ingest a YouTube or social media page — it needs a direct ' +
                'audio file URL. Use Supadata for this link.',
                'ENGINE_MISMATCH',
            );
        }
        return assemblyai.transcribe(url, settings.assemblyAiApiKey, {
            diarize: request.diarize,
            lang: request.spokenLang,
            timeoutMs,
            onProgress: report,
        });
    }

    return supadata.fetchTranscript(url, settings.supadataApiKey, {
        langs: request.langs,
        mode: request.mode,
        timeoutMs,
        onProgress: report,
    });
}

/**
 * The property for the link. `youtube_url`-style names when the site is
 * recognized and the setting is on, otherwise the generic one. One, not both:
 * a note carrying the same link twice invites them to drift apart.
 */
function linkFieldName(settings: StenographerSettings, url: string): string {
    const byDefault = settings.platformSpecificUrlField ? sourceUrlFieldName(url) : null;
    const chosen: Record<string, string> = {
        youtube_url: settings.youtubeUrlFieldName,
        apple_podcasts_url: settings.applePodcastEpisodeFieldName,
        spotify_url: settings.spotifyUrlFieldName,
    };
    const name = byDefault === null ? '' : chosen[byDefault] ?? byDefault;
    return name === '' ? settings.sourceFieldName : name;
}

/** Every property of a transcript note, under the names chosen in settings. */
export function buildFrontmatter(
    settings: StenographerSettings,
    url: string,
    metadata: SourceMetadata | null,
    transcript: TranscriptResult,
    youtubeChannel: string | null,
): Record<string, unknown> {
    const s = settings;
    const frontmatter: Record<string, unknown> = {};
    // An empty name means "don't write it". The first value for a name wins.
    const put = (name: string, value: unknown): void => {
        if (name !== '' && value !== null && value !== undefined && !(name in frontmatter)) frontmatter[name] = value;
    };

    put(s.titleFieldName, metadata?.title ?? 'Untitled transcript');
    put(linkFieldName(s, url), url);
    put(s.channelFieldName, metadata?.authorName);
    put(s.youtubeChannelFieldName, youtubeChannel);
    if (metadata?.platform === 'apple_podcasts') {
        put(s.applePodcastShowFieldName, metadata.channelUrl);
        put(s.podcastFeedFieldName, metadata.feedUrl);
    }
    put(s.publishedFieldName, metadata?.createdAt?.slice(0, 10));
    put(s.durationFieldName, metadata?.durationSeconds == null ? null : Math.round(metadata.durationSeconds));
    put(s.thumbnailFieldName, metadata?.thumbnailUrl);
    put(s.platformFieldName, metadata?.platform);
    if (s.includeProviderTags && metadata?.tags.length) put('tags', metadata.tags);
    put(s.languageFieldName, transcript.lang);
    put(s.engineFieldName, transcript.engine);
    put(s.transcribedDateFieldName, new Date().toISOString());
    return frontmatter;
}

/** Build frontmatter + LFM body and create the note. */
async function writeNote(
    app: App,
    settings: StenographerSettings,
    url: string,
    metadata: SourceMetadata | null,
    transcript: TranscriptResult,
    youtubeChannel: string | null,
): Promise<TFile> {
    const frontmatter = buildFrontmatter(settings, url, metadata, transcript, youtubeChannel);
    const s = settings;

    const body = renderTranscriptBlock(transcript, {
        targetChars: s.paragraphChars,
        includeSpeakers: s.includeSpeakers,
    });

    const description = s.includeDescription ? (metadata?.description ?? null) : null;
    const sections = [
        `---\n${formatFrontmatter(frontmatter)}\n---`,
        `# ${metadata?.title ?? 'Untitled transcript'}`,
        description !== null ? `> ${description.replace(/\r?\n/g, ' ')}` : null,
        `[Watch or listen at the source](${url})`,
        body,
    ].filter((section): section is string => section !== null);

    const stem = slugifyTitle(metadata?.title ?? null, `Transcript ${Date.now()}`);
    const basename = s.datePrefixFilenames ? `${todayPrefix()} ${stem}` : stem;

    await ensureFolder(app, s.transcriptFolder);
    const path = await uniquePath(app.vault, s.transcriptFolder, basename);

    return app.vault.create(path, `${sections.join('\n\n')}\n`);
}

/**
 * Create the target folder, and any missing parents, if they do not exist.
 *
 * Existence is checked twice, deliberately. `getAbstractFileByPath` consults
 * Obsidian's index, which does NOT reliably include symlinked directories —
 * and symlinked folders are common in vaults that alias content from a repo.
 * For those, the index says "missing", `createFolder` then hits a directory
 * that really is on disk, and the whole run dies on an EEXIST for a folder the
 * user can plainly see. `adapter.exists` asks the filesystem instead. The
 * catch is the third belt: a race or an unindexed case still shouldn't lose a
 * transcript that has already been paid for.
 */
export async function ensureFolder(app: App, folder: string): Promise<void> {
    const normalized = normalizePath(folder).replace(/^\/+|\/+$/g, '');
    if (normalized === '' || normalized === '.') return;

    const segments = normalized.split('/');
    let current = '';
    for (const segment of segments) {
        current = current === '' ? segment : `${current}/${segment}`;

        if (app.vault.getAbstractFileByPath(current) !== null) continue;
        if (await app.vault.adapter.exists(current)) continue;

        try {
            await app.vault.createFolder(current);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (!/already exists/i.test(message)) throw error;
        }
    }
}

/**
 * Append the dual reference the spec asks for: the vault-internal wikilink to
 * the transcript AND the external source URL, so the note the user was reading
 * keeps both halves of the provenance.
 */
async function appendBackLink(
    app: App,
    settings: StenographerSettings,
    activeFile: TFile,
    transcriptFile: TFile,
    sourceUrl: string,
    metadata: SourceMetadata | null,
): Promise<void> {
    const line = settings.linkBackStyle === 'player'
        ? `\n${buildBlock({
            url: sourceUrl,
            title: metadata?.title ?? null,
            by: metadata?.authorName ?? null,
            transcript: `[[${transcriptFile.basename}]]`,
        })}`
        : `- Transcript: [[${transcriptFile.basename}]] — source: ${sourceUrl}`;
    await app.vault.process(activeFile, existing => {
        if (existing.includes(`[[${transcriptFile.basename}]]`)) return existing;
        const separator = existing.endsWith('\n') ? '' : '\n';
        return `${existing}${separator}${line}\n`;
    });
}

/** Resolve which engine a request should use, given settings and URL shape. */
export function resolveEngine(
    settings: StenographerSettings,
    url: string,
): EngineId | null {
    const keys = {
        supadata: settings.supadataApiKey.trim() !== '',
        assemblyai: settings.assemblyAiApiKey.trim() !== '',
    };

    if (settings.defaultEngine === 'supadata') return keys.supadata ? 'supadata' : null;
    if (settings.defaultEngine === 'assemblyai') return keys.assemblyai ? 'assemblyai' : null;

    // 'auto' — the URL-shape rules are the single source of routing truth.
    return chooseEngine(url, keys);
}
