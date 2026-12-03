// stenographer/src/modals/EmbedModal.ts

import { FuzzySuggestModal, type App, type FuzzyMatch } from 'obsidian';
import { library, type LibraryItem } from '../embed/library';
import type { StenographerSettings } from '../settings/settings';
import { firstUrlIn } from '../utils/urls';

type Choice = LibraryItem | { url: string };

/** Pick something already transcribed, or paste any link. */
export class EmbedModal extends FuzzySuggestModal<Choice> {
    constructor(app: App, private readonly settings: StenographerSettings, private readonly choose: (url: string) => void) {
        super(app);
        this.setPlaceholder('Paste a link, or search your transcripts');
    }

    getItems(): Choice[] {
        return library(this.app, this.settings);
    }

    getSuggestions(query: string): FuzzyMatch<Choice>[] {
        const url = firstUrlIn(query);
        return url !== null ? [{ item: { url }, match: { score: 0, matches: [] } }] : super.getSuggestions(query);
    }

    getItemText(item: Choice): string {
        return 'title' in item ? [item.title, item.by].filter(Boolean).join(' — ') : `Embed ${item.url}`;
    }

    onChooseItem(item: Choice): void {
        this.choose(item.url);
    }
}
