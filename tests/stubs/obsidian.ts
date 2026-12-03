// Runtime stand-in for the `obsidian` module, which ships types only.
// Tests set `globalThis.__requestUrl` to answer requests.
(globalThis as { window?: unknown }).window ??= globalThis;

export interface StubRequest { url: string; body?: string }
export type StubHandler = (req: StubRequest) => { status: number; body: unknown };

export async function requestUrl(req: StubRequest): Promise<{ status: number; text: string }> {
    const handler = (globalThis as { __requestUrl?: StubHandler }).__requestUrl;
    if (!handler) throw new Error(`no handler for ${req.url}`);
    const { status, body } = handler(req);
    return { status, text: typeof body === 'string' ? body : JSON.stringify(body) };
}

export const normalizePath = (p: string): string => p.replace(/\/+/g, "/").replace(/^\/|\/$/g, "") || "/";
export class PluginSettingTab {
    constructor(public app: unknown, public plugin: unknown) {}
    refreshDomState(): void {}
}

export class Notice {
    setMessage(): void {}
    hide(): void {}
}
