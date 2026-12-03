# Stenographer

**Turn videos, podcasts and meetings into searchable transcripts, and play them inside your notes.**

Paste a link, or a meeting transcript. Get a note. The video's title, channel, publish date, duration, and thumbnail land in YAML frontmatter; the words land in the body as a timestamped, speaker-aware transcript. Spoken content becomes searchable, linkable, quotable material in your vault instead of a URL you'll never open again.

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

**0.3.3 and 0.3.2: ready for review.** Building the source gives the same `main.js` we release, and the newest Obsidian review rules pass.

**0.3.1: who made it, and where you used it.**

- **Channel links** for YouTube, and episode and show links for Apple Podcasts.
- **Apple Podcasts episodes** can be transcribed from their link.
- **Your property names,** set in settings.
- **Embeds show up in backlinks.**

**0.3.0: meetings, players and whole sentences.**

- **Meeting transcripts.** Paste one from Granola, or open a file from Zoom. It's saved beside your note about the meeting, with a matching name.
- **Players in your notes.** YouTube, Apple Podcasts, Spotify, SoundCloud, Vimeo, and direct audio or video files.
- **Paragraphs you can read,** made of whole sentences.

Full notes: [0.3.3](changelog/releases/0.3.3.md), [0.3.2](changelog/releases/0.3.2.md), [0.3.1](changelog/releases/0.3.1.md), [0.3.0](changelog/releases/0.3.0.md)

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
youtube_channel_url: "https://www.youtube.com/@somechannel"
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

### Choose your property names

Every property has a name you can change in settings, including the links: `youtube_url`, `youtube_channel_url`, `apple_podcast_url` for an episode, and `apple_podcast_channel_url` for its show. Empty a name and that property isn't written. Title, link and engine are always written.

An Apple Podcasts episode link works too. Stenographer asks Apple for the recording, so the episode must be among the show's latest 200.

### Bring in a meeting

1. Open your note about the meeting, and run **Add transcript to this meeting note**. No note yet? Run **Import meeting transcript**.
2. Paste the transcript, or drop in a VTT, SRT or text file. Zoom's chat file works too.
3. Check the date, the names and the preview, then save.

```
2026-11-17 Call with Acme.md                 ← your note, name unchanged
2026-11-17 Call with Acme - Transcript.md    ← added beside it
```

Each note links to the other. Importing the same text again opens the first copy. Meeting transcripts always get `publish: false`.

### Embed a video or podcast

Run **Embed video or podcast**. Paste a link or pick a transcript, check the preview, and embed. This is the block it writes:

````markdown
```media
url: https://youtu.be/NnTvZWp5Q7o
title: A talk worth quoting
by: Some Channel
start: 1:30
```
Source: [[A talk worth quoting]]
````

| Line | What it does |
|---|---|
| `url` | The video, podcast or recording. The only line you need |
| `type` | `audio` or `video`, for a direct link that doesn't end in a file name |
| `title`, `by` | The text under the player |
| `start` | Where to begin: `90`, `1:30`, `1:02:03` or `1m30s`. Apple Podcasts and SoundCloud ignore it |

The `Source` line sits below the block because Obsidian doesn't count links inside one. There, it shows up in backlinks and survives renames.

## Under the hood

**Why two engines, and why this split.** AssemblyAI and Deepgram are excellent transcribers that require a *direct media URL* — they will not ingest a YouTube page. Getting a media URL out of YouTube means running `yt-dlp` somewhere, which means either shipping a Python dependency to every user or standing up a server. Stenographer v1 does neither. Supadata ingests the platform URL itself, so the plugin stays a plugin. AssemblyAI earns its place on the other side of the split: it's the only engine here that knows *who* is speaking, so direct audio links route to it when a key exists.

The routing rule lives in exactly one place (`src/utils/urls.ts::chooseEngine`) and the modal renders its answer live, because "AssemblyAI can't take a YouTube link" is the kind of constraint that's invisible until it fails.

**Caption fragments become sentences.** Captions arrive as fragments that stop anywhere. Stenographer joins one speaker's captions and splits at the ends of sentences, up to a length you choose. A **speaker change always starts a new paragraph**. Captions with no punctuation are cut between words.

**Nothing overwrites.** A transcript can represent minutes of paid API time. Filename collisions resolve by appending ` 2`, ` 3` — Obsidian's own convention — and never by clobbering.

**Failures are ranked by what you lose.** Metadata is fetched first because it names the file, but a metadata failure returns `null` and the run continues: losing a title is annoying, losing a transcript you already paid for is not acceptable. An empty transcript, by contrast, stops the run with an actionable message rather than creating a hollow note.

**Requests go through Obsidian's `requestUrl`,** not browser `fetch` — a marketplace requirement, and it sidesteps CORS by threading through the Electron main process.

**Symlinked folders work.** Obsidian's index doesn't reliably contain symlinked directories, and plenty of vaults alias folders in from a repo. The usual "index says missing, so create it" idiom would hit a real directory, throw, and lose your transcript *after* the paid API call — so existence is checked against the filesystem adapter too.

### Files

```
main.ts                          command + ribbon registration
src/modals/                      transcribe, import a meeting, embed, rename
src/meeting/                     read, name and save meeting transcripts
src/embed/                       the `media` block and its players
src/services/pipeline.ts         URL → metadata → transcript → note
src/services/supadataService.ts  platform engine (sync 200 / async 202 + polling)
src/services/assemblyAiService.ts diarization engine (submit + poll)
src/utils/languages.ts           which caption track to ask for
src/transcript/lfm.ts            :::transcript rendering, whole-sentence paragraphs
src/utils/urls.ts                platform detection + engine routing
src/utils/filename.ts            slugs, date prefixes, collision policy
src/settings/                    settings shape + settings tab
```

## What's next

Named in the spec, not in this cut:

- **Chapters and time bands** as headings in long transcripts.
- **Word files, and Teams, Meet and Webex** checked against real exports.
- **Players on websites,** through LFM.
- **Token-by-token streaming** into the note body as the transcript arrives.
- **Playlists and channels** — select some or all items, process in parallel.
- **The `intelligence:` frontmatter block** — hooks, sentiment, topics, summary.

## Accounts, cost, and network use

Stenographer needs an account and API key with at least one of these services. Both have free tiers; heavier use is paid, and you pay the service directly.

| Service | What it's for | What it receives |
|---|---|---|
| [Supadata](https://supadata.ai/) | Captions, transcripts, and details for video links | The link, your language choice, and your key |
| [AssemblyAI](https://www.assemblyai.com/) (optional) | Transcripts of audio files, with speaker labels | The link, your language choice, and your key |

Requests go out only when you run a transcription. When a Supadata key is set, it also looks up the title and other details for audio links that AssemblyAI transcribes. For YouTube links it asks YouTube for the channel's address, and for Apple Podcasts links it asks Apple for the episode. Neither needs a key. The plugin sends nothing else from your vault and has no telemetry.

**Meeting transcripts** are read on your computer and never sent anywhere. **Players** load from the site in the link (YouTube, through Obsidian's own embed; Apple, Spotify, SoundCloud, Vimeo, or the file's own site) when you open a note or a preview that contains one. Those sites can see that visit.

 Your keys are saved as plain text in the plugin's `data.json`, so leave that file out of anything you share.

On Supadata, existing captions cost 1 credit and a new transcript costs 2 credits a minute. Stenographer makes a second 1-credit request when the first answer is in the wrong language and a better one exists.

## License

[The Unlicense](LICENSE)

---

Part of [Content Farm](https://github.com/lossless-group/content-farm), The Lossless Group's family of Obsidian plugins.
