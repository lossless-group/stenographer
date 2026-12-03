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
        const key = fm[settings.sourceFieldName] !== undefined
            ? settings.sourceFieldName
            : Object.keys(fm).find(name => name.endsWith('_url') && /^https?:/.test(text(fm[name]) ?? ''));
        const url = key === undefined ? null : text(fm[key]);
        if (url === null) continue;
        items.push({ file, url, title: text(fm[settings.titleFieldName]) ?? file.basename, by: text(fm[settings.channelFieldName]) });
    }
    return items.sort((a, b) => b.file.stat.mtime - a.file.stat.mtime);
}
