// stenographer/src/modals/MeetingModal.ts

import { Modal, Notice, Setting, debounce, type App, type TFile, type TextComponent } from 'obsidian';
import type StenographerPlugin from '../../main';
import { importMeeting, outputName, safeName } from '../meeting/importMeeting';
import { readMeetingName, withDate, type NameStyle } from '../meeting/names';
import { isRealDate, looksLikeAttendance, parseMeeting, type MeetingLabel, type MeetingSource, type ParsedMeeting } from '../meeting/parse';
import { formatTimestamp } from '../transcript/lfm';

const SOURCES: Record<MeetingSource, string> = {
    granola: 'Granola', zoom: 'Zoom', meet: 'Google Meet', teams: 'Microsoft Teams', webex: 'Webex', other: 'Other',
};

/** One window: paste or open a transcript, check the names, save it. */
export class MeetingModal extends Modal {
    private raw = '';
    private parsed: ParsedMeeting | null = null;
    private name = '';
    private date = '';
    private style: NameStyle = 'vault';
    private label: MeetingLabel = 'Transcript';
    private source: MeetingSource = 'other';
    private folder: string;
    private linkFromNote = true;
    private nameEdited = false;
    private dateEdited = false;
    private speakerNames: Record<string, string> = {};
    private saving = false;

    private textArea: HTMLTextAreaElement | null = null;
    private detailsEl: HTMLElement | null = null;
    private statusEl: HTMLElement | null = null;
    private previewEl: HTMLElement | null = null;

    constructor(
        app: App,
        private readonly plugin: StenographerPlugin,
        private note: TFile | null,
        private readonly sourceFile: TFile | null = null,
    ) {
        super(app);
        this.folder = note?.parent?.path ?? sourceFile?.parent?.path ?? plugin.settings.meetingFolder;
        if (note !== null) this.useNote(note);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        this.modalEl.addClass('stenographer-modal');
        this.setTitle(this.note === null ? 'Import meeting transcript' : `Add transcript to ${this.note.basename}`);

        const reparse = debounce(() => { this.read(this.textArea?.value ?? '', null); }, 250, true);
        this.textArea = contentEl.createEl('textarea', { cls: 'stenographer-paste' });
        this.textArea.placeholder = 'Paste a transcript here, or drop a caption or text file.';
        this.textArea.setAttribute('aria-label', 'Transcript');
        this.textArea.addEventListener('input', reparse);

        this.modalEl.addEventListener('dragover', event => { event.preventDefault(); });
        this.modalEl.addEventListener('drop', event => {
            const file = event.dataTransfer?.files[0];
            if (file === undefined) return;
            event.preventDefault();
            void this.openFile(file);
        });

        const picker = contentEl.createEl('input', { type: 'file', cls: 'stenographer-hidden' });
        picker.accept = '.vtt,.srt,.txt,.md';
        picker.addEventListener('change', () => {
            const file = picker.files?.[0];
            if (file !== undefined) void this.openFile(file);
            picker.value = '';
        });
        new Setting(contentEl).addButton(button => button
            .setButtonText('Choose a file')
            .onClick(() => { picker.click(); }));

        this.detailsEl = contentEl.createDiv();
        this.statusEl = contentEl.createDiv({ cls: 'stenographer-routing-note' });
        this.previewEl = contentEl.createDiv({ cls: 'stenographer-preview' });
        new Setting(contentEl)
            .addButton(button => button.setButtonText('Cancel').onClick(() => { this.close(); }))
            .addButton(button => button.setButtonText('Save transcript').setCta().onClick(() => { void this.save(); }));

        this.renderDetails();
        if (this.sourceFile !== null) {
            const file = this.sourceFile;
            void this.app.vault.read(file).then(text => { this.read(text, file.basename); });
        }
    }

    private useNote(note: TFile): void {
        const read = readMeetingName(note.basename);
        this.note = note;
        this.name = read.name;
        this.style = read.style;
        this.folder = note.parent?.path ?? '';
        const occurred: unknown = this.app.metadataCache.getFileCache(note)?.frontmatter?.date_occurred;
        const fromNote = read.date ?? (typeof occurred === 'string' && isRealDate(occurred) ? occurred : null);
        if (fromNote !== null) this.date = fromNote;
    }

    private async openFile(file: File): Promise<void> {
        if (/\.(docx|pdf|csv|xlsx|mp4|m4a|mp3)$/i.test(file.name)) {
            new Notice(`Stenographer can't read ${file.name} yet. Use a VTT, SRT, or text file, or paste the words.`, 8000);
            return;
        }
        this.read(await file.text(), file.name.replace(/\.[^.]+$/, '').replace(/\.transcript$/i, ''));
    }

    /** Take in new text. `stem` is the file's name, when there was a file. */
    private read(raw: string, stem: string | null): void {
        if (looksLikeAttendance(raw)) {
            if (this.textArea !== null) this.textArea.value = '';
            new Notice('Stenographer: that looks like an attendance list with contact details, so it was not imported.', 8000);
            raw = '';
        }
        this.raw = raw;
        if (this.textArea !== null && this.textArea.value !== raw) this.textArea.value = raw;
        this.parsed = raw.trim() === '' ? null : parseMeeting(raw);

        if (this.parsed !== null) {
            const { parsed } = this;
            this.label = parsed.label;
            this.source = parsed.source;
            const fromFile = stem === null ? null : readMeetingName(stem);
            if (this.note === null) {
                if (!this.nameEdited) {
                    this.name = parsed.title ?? fromFile?.name ?? this.name;
                    this.style = parsed.title === null ? (fromFile?.style ?? 'vault') : 'vault';
                }
                if (!this.dateEdited) this.date = parsed.date ?? fromFile?.date ?? '';
            } else if (this.date === '') {
                this.date = parsed.date ?? fromFile?.date ?? '';
            }
            this.speakerNames = {};
            for (const speaker of parsed.speakers) {
                this.speakerNames[speaker] = parsed.source === 'granola' && speaker === 'Me' && this.plugin.settings.yourName !== ''
                    ? this.plugin.settings.yourName
                    : parsed.source === 'granola' && speaker === 'Them' ? 'Unknown speaker' : speaker;
            }
        }
        this.renderDetails();
    }

    private renderDetails(): void {
        const el = this.detailsEl;
        if (el === null) return;
        el.empty();
        let nameText: TextComponent | null = null;

        if (this.note === null) {
            const sameDay = this.date === '' ? [] : this.app.vault.getMarkdownFiles().filter(file =>
                file.basename.startsWith(this.date) &&
                this.app.metadataCache.getFileCache(file)?.frontmatter?.transcript_id === undefined);
            if (sameDay.length > 0) {
                new Setting(el)
                    .setName('Meeting note')
                    .setDesc('Notes from the same day. Choose one to save the transcript beside it.')
                    .addDropdown(dropdown => {
                        dropdown.addOption('', 'None');
                        for (const file of sameDay) dropdown.addOption(file.path, file.basename);
                        dropdown.onChange(path => {
                            const file = sameDay.find(candidate => candidate.path === path);
                            if (file === undefined) return;
                            this.useNote(file);
                            this.renderDetails();
                        });
                    });
            }
            new Setting(el).setName('Meeting name').addText(text => {
                nameText = text;
                text.setValue(this.name).setPlaceholder('Call with…').onChange(value => {
                    this.name = value;
                    this.nameEdited = true;
                    this.renderStatus();
                });
            });
        } else {
            new Setting(el).setName('Meeting note').setDesc(this.note.basename);
            new Setting(el)
                .setName('Link from the meeting note')
                .setDesc('Adds one property to that note, pointing to the transcript.')
                .addToggle(toggle => toggle.setValue(this.linkFromNote).onChange(value => { this.linkFromNote = value; }));
        }

        new Setting(el).setName('Date of the meeting').addText(text => {
            text.inputEl.type = 'date';
            text.setValue(this.date).onChange(value => {
                if (this.note === null && this.date !== '' && value !== '' && this.name.startsWith(this.date)) {
                    this.name = value + this.name.slice(this.date.length);
                    nameText?.setValue(this.name);
                }
                this.date = value;
                this.dateEdited = true;
                this.renderStatus();
            });
            // Refresh the same-day list once the date is settled.
            text.inputEl.addEventListener('blur', () => { if (this.note === null) window.setTimeout(() => { this.renderDetails(); }, 150); });
        });

        new Setting(el).setName('Folder').addText(text => text
            .setValue(this.folder)
            .onChange(value => { this.folder = value.trim(); this.renderStatus(); }));

        if (this.parsed !== null) {
            new Setting(el).setName('From').addDropdown(dropdown => dropdown
                .addOptions(SOURCES)
                .setValue(this.source)
                .onChange(value => { this.source = value as MeetingSource; }));

            const { speakers } = this.parsed;
            if (speakers.length > 0 && speakers.length <= 30) {
                const box = el.createEl('details');
                box.createEl('summary', { text: `Speakers (${speakers.length}): check or change names` });
                box.open = speakers.includes('Me') && this.plugin.settings.yourName === '';
                for (const speaker of speakers) {
                    new Setting(box)
                        .setName(speaker)
                        .setDesc(speaker === 'Me' && this.source === 'granola' ? 'Your name. Remembered for next time.' : '')
                        .addText(text => text
                            .setValue(this.speakerNames[speaker] ?? speaker)
                            .onChange(value => { this.speakerNames[speaker] = value; this.renderStatus(); }));
                }
            }
        }
        this.renderStatus();
    }

    /** The name every file from this meeting shares. */
    private sharedName(): string {
        return this.note !== null ? this.name : withDate(this.name, this.date, this.style);
    }

    private problem(): string | null {
        if (this.parsed === null || this.parsed.words === 0) return 'Paste a transcript or choose a file.';
        if (!isRealDate(this.date)) return 'Add the date of the meeting.';
        if (this.name.trim() === '') return 'Add a name for the meeting.';
        return null;
    }

    private renderStatus(): void {
        if (this.statusEl === null || this.previewEl === null) return;
        this.statusEl.empty();
        this.previewEl.empty();
        const { parsed } = this;

        if (parsed !== null) {
            const last = parsed.segments[parsed.segments.length - 1];
            const first = parsed.segments[0];
            const facts = [`${parsed.words.toLocaleString()} words`];
            if (parsed.speakers.length > 0) facts.push(`${parsed.speakers.length} speakers`);
            if (parsed.timed && first !== undefined && last !== undefined) {
                facts.push(`${formatTimestamp(first.offsetMs)} to ${formatTimestamp(last.offsetMs + last.durationMs)}`);
            }
            this.statusEl.createDiv({ text: facts.join(' · ') });
            if (parsed.segments.length === 0) this.statusEl.createDiv({ text: 'No speakers found. The words will be saved as they are.' });
            for (const warning of parsed.warnings) this.statusEl.createDiv({ text: warning });
            if (parsed.date !== null && this.date !== '' && parsed.date !== this.date) {
                this.statusEl.createDiv({ text: `The transcript says ${parsed.date}. Check the date.` });
            }
            for (const segment of [first, last]) {
                if (segment === undefined) continue;
                const speaker = segment.speaker === null ? '' : `${this.speakerNames[segment.speaker] ?? segment.speaker}: `;
                const words = segment.text.length > 110 ? `${segment.text.slice(0, 110)}…` : segment.text;
                this.previewEl.createDiv({ text: `${segment === first ? 'Starts' : 'Ends'} — ${speaker}${words}` });
            }
        }

        const problem = this.problem();
        this.statusEl.createDiv({ text: problem ?? `Saves: ${outputName(this.sharedName(), this.label, this.style)}.md` });
        if (problem === null && this.note !== null) this.statusEl.createDiv({ text: `Beside: ${this.note.basename}.md` });
    }

    private async save(): Promise<void> {
        const problem = this.problem();
        if (problem !== null || this.parsed === null) {
            new Notice(`Stenographer: ${problem ?? 'nothing to save.'}`);
            return;
        }
        if (this.saving) return;
        this.saving = true;

        try {
            const { settings } = this.plugin;
            const result = await importMeeting(this.app, {
                raw: this.raw,
                parsed: this.parsed,
                name: safeName(this.sharedName()),
                style: this.style,
                label: this.label,
                source: this.source,
                date: this.date,
                folder: this.folder,
                note: this.note,
                linkFromNote: this.linkFromNote,
                speakerNames: this.speakerNames,
                speakersProperty: settings.meetingSpeakersProperty,
                paragraphChars: settings.paragraphChars,
            });

            const me = this.speakerNames['Me']?.trim() ?? '';
            if (this.parsed.source === 'granola' && me !== '' && me !== 'Me') settings.yourName = me;
            if (this.note === null && this.sourceFile === null) settings.meetingFolder = this.folder;
            await this.plugin.saveSettings();

            this.close();
            new Notice(result.existing
                ? `Stenographer: this transcript is already in your vault. Opening ${result.file.basename}.`
                : `Stenographer: saved ${result.file.basename}.`);
            await this.app.workspace.getLeaf(false).openFile(result.file);
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            new Notice(`Stenographer couldn't finish saving. ${message}`, 10000);
            console.error('Stenographer meeting import error:', error);
        } finally {
            this.saving = false;
        }
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
