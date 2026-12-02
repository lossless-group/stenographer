// stenographer/src/utils/json.ts

/**
 * Parse a response body, or null when it isn't JSON. Obsidian's own
 * `response.json` throws on an HTML error page or an empty body, which would
 * hide the status code the user needs to see.
 */
export function parseJson(text: string): unknown {
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return null;
    }
}
