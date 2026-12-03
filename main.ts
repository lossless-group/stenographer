import { Notice, Plugin, TFile, type Editor } from 'obsidian';
import { MeetingModal } from './src/modals/MeetingModal';
import { RenameCompanionsModal } from './src/modals/RenameCompanionsModal';
import { EmbedModal } from './src/modals/EmbedModal';
import { renderEmbed } from './src/embed/render';
import { companionsOf } from './src/meeting/importMeeting';
import { StenographerModal } from './src/modals/StenographerModal';
import { StenographerSettingTab } from './src/settings/settings-tab';
import { DEFAULT_SETTINGS, type StenographerSettings } from './src/settings/settings';
import { firstUrlIn } from './src/utils/urls';

export default class StenographerPlugin extends Plugin {
    // Obsidian 1.13.0 added `settings?: unknown` to the Plugin base class and
    // asks subclasses to narrow it with `declare` rather than redeclare it.
    // Assigned in loadSettings(), which onload() awaits before anything reads it.
    declare settings: StenographerSettings;

    async onload(): Promise<void> {
        await this.loadSettings();

        this.addRibbonIcon(
            'captions',
            'Generate transcript from URL',
            () => { this.openModal(null); },
        );

        this.addSettingTab(new StenographerSettingTab(this.app, this));
        this.registerCommands();
        this.registerMeetingEvents();
        this.registerEmbeds();
    }

    async loadSettings(): Promise<void> {
        const saved = (await this.loadData()) as (Partial<StenographerSettings> & { lineTargetChars?: number }) | null;
        this.settings = { ...DEFAULT_SETTINGS, ...saved };
        // 0.2 counted characters per line. Keep a value someone chose; 220 was the default.
        const old = saved?.lineTargetChars;
        if (saved?.paragraphChars === undefined && old !== undefined && old !== 220) {
            this.settings.paragraphChars = old;
        }
        delete (this.settings as { lineTargetChars?: number }).lineTargetChars;
    }

    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
    }

    private registerCommands(): void {
        // Open empty — the paste-a-link case.
        this.addCommand({
            id: 'transcribe-link',
            name: 'Generate transcript from URL',
            callback: () => { this.openModal(null); },
        });

        // Open prefilled from the editor. Prefers the selection, falls back to
        // the current line, so "cursor sitting in a link" works without the
        // user having to select it precisely.
        this.addCommand({
            id: 'transcribe-link-in-note',
            name: 'Generate transcript from the URL under the cursor',
            editorCallback: (editor: Editor) => {
                const selection = editor.getSelection();
                const haystack = selection !== '' ? selection : editor.getLine(editor.getCursor().line);
                const url = firstUrlIn(haystack);

                if (url === null) {
                    new Notice('Stenographer: no link found in the selection or current line.');
                    return;
                }
                this.openModal(url);
            },
        });
    }

    private registerEmbeds(): void {
        // `media` is the block we write. `stenographer` always works, even if
        // another plugin took `media` first, which makes registering it throw.
        for (const language of ['stenographer', 'media']) {
            try {
                this.registerMarkdownCodeBlockProcessor(language, (source, el, ctx) =>
                    renderEmbed(this.app, source, el, ctx));
            } catch (error) {
                console.warn(`Stenographer: another plugin already draws "${language}" blocks.`, error);
            }
        }

        this.addCommand({
            id: 'embed-media',
            name: 'Embed video or podcast',
            editorCallback: (editor, ctx) => {
                const notePath = ctx.file?.path ?? '';
                const selection = editor.getSelection();
                const line = editor.getCursor().line;
                const found = firstUrlIn(selection !== '' ? selection : editor.getLine(line));
                new EmbedModal(this.app, this.settings, found, notePath, (block, url) => {
                    this.insertEmbed(editor, block, url);
                }).open();
            },
        });
    }

    /**
     * A link alone on its line becomes the player. Anything else on the line
     * is left alone, and the player goes underneath.
     */
    private insertEmbed(editor: Editor, block: string, url: string): void {
        const line = editor.getCursor('to').line;
        const current = editor.getLine(line);
        const alone = current.trim() === '' || current.replace(/^\s*!?(?:\[[^\]]*\]\(|<)?|[)>]?\s*$/g, '') === url;
        const before = line > 0 && editor.getLine(line - 1).trim() !== '' && alone ? '\n' : '';
        const after = line < editor.lastLine() && editor.getLine(line + 1).trim() === '' ? '\n' : '\n\n';

        if (alone) {
            editor.replaceRange(`${before}${block}${after.slice(1)}`, { line, ch: 0 }, { line, ch: current.length });
        } else {
            editor.replaceRange(`\n\n${block}${after.slice(1)}`, { line, ch: current.length });
        }
        editor.setCursor({ line: Math.min(editor.lastLine(), line + `${alone ? before : '\n\n'}${block}`.split('\n').length), ch: 0 });
    }

    /** Right-click on a caption file, and renames of a meeting note. */
    private registerMeetingEvents(): void {
        this.addCommand({
            id: 'import-meeting-transcript',
            name: 'Import meeting transcript',
            callback: () => { new MeetingModal(this.app, this, null).open(); },
        });

        this.addCommand({
            id: 'add-transcript-to-meeting-note',
            name: 'Add transcript to this meeting note',
            checkCallback: (checking: boolean) => {
                const note = this.app.workspace.getActiveFile();
                if (note?.extension !== 'md') return false;
                if (!checking) new MeetingModal(this.app, this, note).open();
                return true;
            },
        });

        this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
            if (!(file instanceof TFile)) return;
            if (['vtt', 'srt', 'txt'].includes(file.extension)) {
                menu.addItem(item => item
                    .setTitle('Import meeting transcript')
                    .setIcon('captions')
                    .onClick(() => { new MeetingModal(this.app, this, null, file).open(); }));
            } else if (file.extension === 'md') {
                menu.addItem(item => item
                    .setTitle('Add meeting transcript')
                    .setIcon('captions')
                    .onClick(() => { new MeetingModal(this.app, this, file).open(); }));
            }
        }));

        this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
            if (!(file instanceof TFile) || file.extension !== 'md') return;
            const oldName = oldPath.split('/').pop()?.replace(/\.md$/, '') ?? '';
            if (oldName === file.basename) return;
            const companions = companionsOf(this.app, file, oldName);
            if (companions.length > 0) new RenameCompanionsModal(this.app, file, oldName, companions).open();
        }));
    }

    private openModal(prefillUrl: string | null): void {
        new StenographerModal(
            this.app,
            this,
            prefillUrl,
            this.app.workspace.getActiveFile(),
        ).open();
    }
}
