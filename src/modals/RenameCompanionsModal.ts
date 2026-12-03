// stenographer/src/modals/RenameCompanionsModal.ts

import { Modal, Notice, Setting, type App, type TFile } from 'obsidian';

/** After a meeting note is renamed, offer to rename what belongs to it. */
export class RenameCompanionsModal extends Modal {
    constructor(
        app: App,
        private readonly note: TFile,
        private readonly oldName: string,
        private readonly companions: TFile[],
    ) {
        super(app);
    }

    onOpen(): void {
        this.setTitle('Rename the transcript too?');
        const list = this.contentEl.createEl('ul');
        for (const file of this.companions) list.createEl('li', { text: `${file.basename} → ${this.newName(file)}` });

        new Setting(this.contentEl)
            .addButton(button => button.setButtonText('Leave as is').onClick(() => { this.close(); }))
            .addButton(button => button
                .setButtonText('Rename')
                .setCta()
                .onClick(() => { this.close(); void this.rename(); }));
    }

    private newName(file: TFile): string {
        return `${this.note.basename}${file.basename.slice(this.oldName.length)}`;
    }

    private async rename(): Promise<void> {
        for (const file of this.companions) {
            const path = `${file.path.slice(0, file.path.length - file.name.length)}${this.newName(file)}.md`;
            try {
                await this.app.fileManager.renameFile(file, path);
                await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                    fm.meeting = this.note.basename;
                    if (typeof fm.title === 'string') fm.title = fm.title.replace(this.oldName, () => this.note.basename);
                });
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Unknown error';
                new Notice(`Stenographer: couldn't rename ${file.basename}. ${message}`, 10000);
            }
        }
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
