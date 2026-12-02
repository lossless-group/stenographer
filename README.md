# Stenographer

**Turn a YouTube, TikTok, or podcast link into a note with full frontmatter and a timestamped transcript.**

Paste a link. Get a note. The video's title, channel, publish date, duration, and thumbnail land in YAML frontmatter; the words land in the body as a timestamped, speaker-aware transcript. Spoken content becomes searchable, linkable, quotable material in your vault instead of a URL you'll never open again.

![Screenshot](https://ik.imagekit.io/xvpgfijuw/lossless-content-embeds/2026-08-08_Screenshot_Stenographer_9.05.49%E2%80%AFPM.png)

- [Why care?](#why-care)
- [What's new?](#whats-new)
- [How it works](#how-it-works)
- [Under the hood](#under-the-hood)
- [What's next](#whats-next)

## Why care?

The best thinking in a lot of fields is now spoken, not written — a two-hour podcast, a conference talk, a founder interview. That material is effectively invisible to a note-taking practice built on text. You can't grep it, can't link to a claim inside it, can't quote it without scrubbing a timeline.

Stenographer closes that gap in one command. The transcript lands **in your vault**, in **your** folder structure, under **your** frontmatter conventions — not in a SaaS silo you rent access to. Once it's a note, every tool you already use on notes works on it: backlinks, search, tags, dataview, your own plugins.

The transcript is written as a `:::transcript` block that reads cleanly as plain Markdown in any editor. Clickable timestamps on published sites are [planned, not built yet](https://github.com/lossless-group/lfm/blob/development/context-v/specs/Maintain-Transcript-Blocks-and-Dialog-Embeds.md).

## What's new?

**0.2.0: transcripts come back in your language.** A YouTube video can carry captions in twenty languages, and Stenographer used to take whichever came first. An English video could arrive in Bengali. Now it asks for the language Obsidian is set to, or the ones you list in settings, and tells you if none of them exist.

Also in this version:

- **The settings show up in Obsidian's settings search.** This needs Obsidian 1.13 or later.
- **Recordings in any language work with AssemblyAI.** The language is detected instead of assumed to be English.
- **Clear messages when something fails,** including when a video has no captions.

Full notes: [changelog/releases/0.2.0.md](changelog/releases/0.2.0.md)

## How it works

Install a key, then paste a link.

1. **Add an API key.** Settings → Stenographer. A **Supadata** key is the one to add first — it's the only engine that ingests a YouTube page directly, so it covers YouTube, TikTok, Instagram, X, and Facebook. An **AssemblyAI** key is optional and adds speaker labels for podcast MP3s and raw audio URLs.
2. **Run a command** from the palette, or click the ribbon icon.
3. **Choose a mode.** *Existing captions only* is fastest and cheapest. *Always transcribe* makes a fresh transcript. The default uses captions if there are any and transcribes if not.
4. **Choose a language,** if you want one other than your usual. Type `es`, or `es, en` to try several in order. English is always tried last. When you choose *Always transcribe*, you get the language spoken in the video.
5. **Get a note** in your transcript folder, opened for you.

The result looks like this:

```markdown
---
title: "How We Think About Distribution"
youtube_url: "https://www.youtube.com/watch?v=…"
channel: "Some Channel"
date_published: "2026-04-02"
duration_seconds: 3720
transcript_engine: "supadata"
date_transcribed: "2026-08-08T19:04:11.000Z"
---

# How We Think About Distribution

[Watch or listen at the source](https://www.youtube.com/watch?v=…)

:::transcript
[00:00] **A**: The thing everybody gets wrong about distribution is that they treat it as a channel problem.

[00:14] **B**: Say more about that.
:::
```

## Under the hood

**Why two engines, and why this split.** AssemblyAI and Deepgram are excellent transcribers that require a *direct media URL* — they will not ingest a YouTube page. Getting a media URL out of YouTube means running `yt-dlp` somewhere, which means either shipping a Python dependency to every user or standing up a server. Stenographer v1 does neither. Supadata ingests the platform URL itself, so the plugin stays a plugin. AssemblyAI earns its place on the other side of the split: it's the only engine here that knows *who* is speaking, so direct audio links route to it when a key exists.

The routing rule lives in exactly one place (`src/utils/urls.ts::chooseEngine`) and the modal renders its answer live, because "AssemblyAI can't take a YouTube link" is the kind of constraint that's invisible until it fails.

**Caption fragments get merged.** YouTube caption tracks arrive as 2–5 word fragments. One timestamped line per fragment is an unreadable wall. Adjacent fragments merge up to a configurable character budget — but a **speaker change always starts a new line** regardless of length, because losing a diarization boundary to save a line break loses actual meaning.

**Nothing overwrites.** A transcript can represent minutes of paid API time. Filename collisions resolve by appending ` 2`, ` 3` — Obsidian's own convention — and never by clobbering.

**Failures are ranked by what you lose.** Metadata is fetched first because it names the file, but a metadata failure returns `null` and the run continues: losing a title is annoying, losing a transcript you already paid for is not acceptable. An empty transcript, by contrast, stops the run with an actionable message rather than creating a hollow note.

**Requests go through Obsidian's `requestUrl`,** not browser `fetch` — a marketplace requirement, and it sidesteps CORS by threading through the Electron main process.

**Symlinked folders work.** Obsidian's index doesn't reliably contain symlinked directories, and plenty of vaults alias folders in from a repo. The usual "index says missing, so create it" idiom would hit a real directory, throw, and lose your transcript *after* the paid API call — so existence is checked against the filesystem adapter too.

### Files

```
main.ts                          command + ribbon registration
src/modals/StenographerModal.ts  the single configuration surface
src/services/pipeline.ts         URL → metadata → transcript → note
src/services/supadataService.ts  platform engine (sync 200 / async 202 + polling)
src/services/assemblyAiService.ts diarization engine (submit + poll)
src/utils/languages.ts           which caption track to ask for
src/transcript/lfm.ts            :::transcript rendering, segment grouping
src/utils/urls.ts                platform detection + engine routing
src/utils/filename.ts            slugs, date prefixes, collision policy
src/settings/                    settings shape + settings tab
```

## What's next

Named in the spec, not in this cut:

- **Zoom recordings** — deferred to v2. Local Zoom files are a file-picker path rather than a URL path, and cloud recordings need OAuth.
- **Token-by-token streaming** into the note body as the transcript arrives.
- **Playlists and channels** — select some or all items, process in parallel.
- **The `intelligence:` frontmatter block** — hooks, sentiment, topics, summary.

## Accounts, cost, and network use

Stenographer needs an account and API key with at least one of these services. Both have free tiers; heavier use is paid, and you pay the service directly.

| Service | What it's for | What it receives |
|---|---|---|
| [Supadata](https://supadata.ai/) | Captions, transcripts, and details for video links | The link, your language choice, and your key |
| [AssemblyAI](https://www.assemblyai.com/) (optional) | Transcripts of audio files, with speaker labels | The link, your language choice, and your key |

Requests go out only when you run a transcription. When a Supadata key is set, it also looks up the title and other details for audio links that AssemblyAI transcribes. The plugin sends nothing else from your vault and has no telemetry. Your keys are saved as plain text in the plugin's `data.json`, so leave that file out of anything you share.

On Supadata, existing captions cost 1 credit and a new transcript costs 2 credits a minute. Stenographer makes a second 1-credit request when the first answer is in the wrong language and a better one exists.

## License

[The Unlicense](LICENSE)

---

Part of [Content Farm](https://github.com/lossless-group/content-farm), The Lossless Group's family of Obsidian plugins.
