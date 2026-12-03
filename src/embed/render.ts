// stenographer/src/embed/render.ts
//
// Draws a ```media block. Obsidian runs code block processors in both
// Reading view and Live Preview.

import { MarkdownRenderChild, MarkdownRenderer, type App, type MarkdownPostProcessorContext } from 'obsidian';
import { parseBlock, playerFor } from './player';

export async function renderEmbed(
    app: App,
    source: string,
    el: HTMLElement,
    ctx: Pick<MarkdownPostProcessorContext, 'sourcePath' | 'addChild'>,
): Promise<void> {
    const block = parseBlock(source);
    const card = el.createDiv({ cls: 'stenographer-embed' });
    if (!/^https?:\/\//i.test(block.url)) {
        card.createDiv({ text: 'Add a line such as "url: https://…" to this block.' });
        return;
    }

    const child = new MarkdownRenderChild(card);
    ctx.addChild(child);
    const player = playerFor(block.url, block.start, block.type);

    if (player?.kind === 'youtube') {
        // Obsidian's own YouTube embed, which keeps working when YouTube changes its rules.
        const box = card.createDiv({ cls: 'stenographer-embed-video' });
        await MarkdownRenderer.render(app, `![](${player.url})`, box, ctx.sourcePath, child);
    } else if (player?.kind === 'frame') {
        const frame = card.createEl('iframe', {
            cls: player.height === null ? 'stenographer-embed-wide' : 'stenographer-embed-frame',
            attr: {
                src: player.src,
                title: block.title ?? 'Player',
                loading: 'lazy',
                referrerpolicy: 'strict-origin-when-cross-origin',
                allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture',
                sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation',
            },
        });
        if (player.height !== null) frame.height = String(player.height);
    } else if (player !== null) {
        const media = card.createEl(player.kind, { cls: 'stenographer-embed-media', attr: { src: player.src } });
        media.controls = true;
        media.preload = 'none';
    }

    const caption = card.createDiv({ cls: 'stenographer-embed-caption' });
    caption.createEl('a', {
        text: block.title ?? block.url,
        cls: 'external-link stenographer-embed-title',
        href: block.url,
        attr: { target: '_blank', rel: 'noopener' },
    });
    if (block.by !== null) caption.createSpan({ text: block.by, cls: 'stenographer-embed-by' });
    const link = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(block.transcript ?? '')?.[1];
    if (link !== undefined) {
        const anchor = caption.createEl('a', { text: 'Transcript', cls: 'internal-link', href: link, attr: { 'data-href': link } });
        child.registerDomEvent(anchor, 'click', event => {
            event.preventDefault();
            // Reading view would otherwise open it a second time.
            event.stopPropagation();
            void app.workspace.openLinkText(link, ctx.sourcePath, event.metaKey || event.ctrlKey);
        });
    }
}
