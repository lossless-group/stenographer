// stenographer/src/modals/EmbedModal.ts

import { Component, Modal, Setting, debounce, type App, type ButtonComponent } from 'obsidian';
import { library, type LibraryItem } from '../embed/library';
import { buildBlock, mediaKey, needsType, parseStart, playerFor, type EmbedBlock, type MediaType } from '../embed/player';
import { renderEmbed } from '../embed/render';
import type { StenographerSettings } from '../settings/settings';
import { firstUrlIn } from '../utils/urls';

/** Choose a transcript or paste a link, check the player, then embed it. */
export class EmbedModal extends Modal {
    private readonly items: LibraryItem[];
    private block: EmbedBlock = { url: '', type: null, title: null, by: null, transcript: null, start: 0 };
    private item: LibraryItem | null = null;
    private startText = '';
    private linkTranscript = true;

    private listEl: HTMLElement | null = null;
    private formEl: HTMLElement | null = null;
    private previewEl: HTMLElement | null = null;
    private button: ButtonComponent | null = null;
    private preview: Component | null = null;
    private readonly refresh = debounce(() => { this.renderPreview(); }, 500, true);

    constructor(
        app: App,
        settings: StenographerSettings,
        private readonly prefill: string | null,
        private readonly notePath: string,
        private readonly insert: (block: string, url: string) => void,
    ) {
        super(app);
        this.items = library(app, settings);
    }

    onOpen(): void {
        const { contentEl } = this;
        this.modalEl.addClass('stenographer-modal');
        this.setTitle('Embed video or podcast');

        const search = contentEl.createEl('input', { type: 'text', cls: 'stenographer-embed-search' });
        search.placeholder = 'Paste a link, or search your transcripts';
        search.setAttribute('aria-label', 'Link or search');
        search.addEventListener('input', () => {
            const url = firstUrlIn(search.value);
            if (url !== null) this.pick(url, null);
            this.renderList(url === null ? search.value : null);
        });
        search.addEventListener('keydown', event => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            const first = this.matches(search.value)[0];
            if (firstUrlIn(search.value) === null && first !== undefined) this.pick(first.url, first);
        });

        this.listEl = contentEl.createDiv({ cls: 'stenographer-embed-list' });
        this.formEl = contentEl.createDiv();
        this.previewEl = contentEl.createDiv({ cls: 'stenographer-embed-preview' });
        new Setting(contentEl)
            .addButton(button => button.setButtonText('Cancel').onClick(() => { this.close(); }))
            .addButton(button => {
                this.button = button;
                button.setButtonText('Embed').setCta().setDisabled(true).onClick(() => { this.submit(); });
            });

        if (this.prefill !== null) {
            search.value = this.prefill;
            this.pick(this.prefill, null);
        } else {
            this.renderList('');
        }
        window.setTimeout(() => { search.focus(); search.select(); }, 0);
    }

    private matches(query: string): LibraryItem[] {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        return this.items.filter(item => {
            const text = `${item.title} ${item.by ?? ''}`.toLowerCase();
            return words.every(word => text.includes(word));
        });
    }

    private renderList(query: string | null): void {
        const list = this.listEl;
        if (list === null) return;
        list.empty();
        if (query === null) return;
        const found = this.matches(query);
        if (found.length === 0) {
            list.createDiv({ text: 'No transcripts found. You can paste any link above.', cls: 'stenographer-embed-by' });
        }
        for (const item of found.slice(0, 50)) {
            const row = list.createEl('button', { cls: 'stenographer-embed-row' });
            row.createSpan({ text: item.title });
            if (item.by !== null) row.createSpan({ text: item.by, cls: 'stenographer-embed-by' });
            row.toggleClass('is-selected', this.item?.file.path === item.file.path);
            row.addEventListener('click', () => { this.pick(item.url, item); this.renderList(query); });
        }
    }

    private pick(url: string, chosen: LibraryItem | null): void {
        this.item = chosen ?? this.items.find(item => mediaKey(item.url) === mediaKey(url)) ?? null;
        this.block = { url, type: null, title: this.item?.title ?? null, by: this.item?.by ?? null, transcript: null, start: 0 };
        this.startText = '';
        this.linkTranscript = true;
        this.renderForm();
        this.refresh();
    }

    private renderForm(): void {
        const form = this.formEl;
        if (form === null) return;
        form.empty();
        const field = (name: string, key: 'title' | 'by'): void => {
            new Setting(form).setName(name).addText(text => text
                .setPlaceholder('Optional')
                .setValue(this.block[key] ?? '')
                .onChange(value => {
                    this.block[key] = value.trim() === '' ? null : value.trim();
                    this.refresh();
                }));
        };
        field('Title', 'title');
        field('By', 'by');

        if (needsType(this.block.url)) {
            new Setting(form)
                .setName('Type')
                .setDesc('This link doesn\'t say what it is. Choose one only if it leads straight to a recording.')
                .addDropdown(dropdown => dropdown
                    .addOption('', 'Just a link')
                    .addOption('audio', 'Audio')
                    .addOption('video', 'Video')
                    .setValue(this.block.type ?? '')
                    .onChange(value => {
                        this.block.type = value === '' ? null : value as MediaType;
                        this.refresh();
                    }));
        }
        if (playerFor(this.block.url) !== null || needsType(this.block.url)) {
            const start = new Setting(form).setName('Start at').setDesc('Such as 12:40. Empty starts at the beginning.');
            start.addText(text => text.setPlaceholder('0:00').onChange(value => {
                this.startText = value.trim();
                this.block.start = parseStart(this.startText);
                const bad = this.startText !== '' && this.block.start === 0 && !/^[0:]+$/.test(this.startText);
                start.setDesc(bad ? 'Use a time such as 12:40 or 1:02:03.' : 'Such as 12:40. Empty starts at the beginning.');
                this.refresh();
            }));
        }
        if (this.item !== null) {
            new Setting(form)
                .setName('Link to the source note')
                .setDesc(this.item.file.basename)
                .addToggle(toggle => toggle.setValue(this.linkTranscript).onChange(value => {
                    this.linkTranscript = value;
                    this.refresh();
                }));
        }
        this.button?.setDisabled(false);
    }

    private current(): EmbedBlock {
        const transcript = this.item !== null && this.linkTranscript
            ? `[[${this.app.metadataCache.fileToLinktext(this.item.file, this.notePath)}]]`
            : null;
        return { ...this.block, transcript };
    }

    private text(): string {
        const block = this.current();
        return buildBlock({ ...block, startText: block.start > 0 ? this.startText : null });
    }

    private renderPreview(): void {
        const el = this.previewEl;
        // A debounced call can arrive after the window has closed.
        if (el === null || !el.isConnected || this.block.url === '') return;
        this.preview?.unload();
        const parent = new Component();
        parent.load();
        this.preview = parent;
        el.empty();
        if (playerFor(this.block.url, 0, this.block.type) === null) {
            el.createDiv({ text: 'No player is available for this link. It will stay a link.', cls: 'stenographer-embed-by' });
        }
        const [fence = ''] = this.text().split('\n```');
        const source = fence.split('\n').slice(1).join('\n');
        void renderEmbed(this.app, source, el.createDiv(), {
            sourcePath: this.notePath,
            addChild: child => { parent.addChild(child); },
        });
    }

    private submit(): void {
        if (this.block.url === '') return;
        const block = this.text();
        const { url } = this.block;
        this.close();
        this.insert(block, url);
    }

    onClose(): void {
        this.preview?.unload();
        this.contentEl.empty();
    }
}
