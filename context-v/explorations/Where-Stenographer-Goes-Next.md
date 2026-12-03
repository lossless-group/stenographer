---
title: "Where Stenographer goes next"
lede: "Nine in ten transcript lines break mid-sentence, and half our videos already come with chapters we ignore."
date_created: 2026-12-02
date_modified: 2026-12-02
date_authored_initial_draft: 2026-12-02
date_authored_current_draft: 2026-12-02
authors:
  - Michael Staton
augmented_with:
  - Claude Code on Claude Opus 5.5
at_semantic_version: 0.0.0.1
status: Draft
tags:
  - Exploration
  - Transcription
  - Obsidian-Plugin
  - Podcasts
  - Meeting-Notes
site_uuid: 63add2c9-741e-408e-ba9f-b99bfbc4a971
hex_code: euyxht
publish: true
type: Explorations
---

# Where Stenographer goes next

## The question

Stenographer turns one link into one note. What should it do next?

There are four directions:

1. **Make the note better to read.**
2. **Bring in transcripts we already have** (Granola, Zoom, and similar).
3. **Follow channels and podcasts**, so transcripts arrive without pasting a link.
4. **Offer more ways to transcribe** than Supadata and AssemblyAI.

## Short answer

| Order | Build | Why now |
|---|---|---|
| 1 | Whole sentences, chapters and time bands | Every note gets better, and it costs nothing to run |
| 2 | Import transcript files, then Granola and Fathom | One file reader covers most meeting apps |
| 3 | Follow channels and podcasts | Useful, but it spends money unattended, so it needs limits first |
| 4 | Groq or OpenAI, and a local engine | One connection covers several services |
| Later | Direct sign-in to Zoom, Meet, Teams and Webex | Most work, and the most permission from others |

## 1. Make the note better to read

### What's wrong

Lines are cut at about 200 characters, wherever that falls. We checked the 11 readable transcripts in our own vault: **1,112 of 1,225 lines (91%) stop in the middle of a sentence.** The cause is `groupSegments` in `src/transcript/lfm.ts`, which counts characters and never looks at punctuation.

We also save the video's chapters without using them. **7 of our 12 notes have the chapter list sitting in the description**, squashed into one line.

### What we tried

We regrouped a 36-minute English transcript by sentence. No AI, no extra cost.

Before (248 pieces):

> `[00:00]` …changes how I write CSS. 6,
>
> `[00:10]` 10, and 14, for example, are massive game changers…

After (123 paragraphs, none over 450 characters):

> `[00:00]` …completely change how I write CSS. 6, 10, and 14, for example, are massive game changers with how I write my CSS.
>
> `[00:13]` Now, most of these are available in all the browsers…

The catch: a sentence often starts partway through a caption, so its time has to be estimated from its position. Expect it to be off by a few seconds.

### Options

| Option | What you get | Limits |
|---|---|---|
| **A. Sentences** | Paragraphs of whole sentences | Some captions have no punctuation. Fall back to today's method |
| **B. Chapters** | A heading for each chapter the creator wrote | Only when there is a list. Check it the way YouTube does: starts at 0:00, at least 3 entries, in order |
| **C. Time bands** | A heading every 5 minutes, such as `## 10:00–15:00` | Cuts across topics, but works on anything |
| **D. AI chapters** | Headings and a summary written by a model | Costs money, can be wrong, sends the text to another service |

A feeds the rest. **Use chapters when they exist, time bands when they don't, and sentences inside both.** Keep D off by default.

### Other fixes for the note

- **Clickable times.** `[12:40]` could open YouTube at 12:40.
- **Keep line breaks in the description.** We flatten it today, which ruins the chapter list.
- **Clean the link.** Our CSS note stored `?is=3kU_…`, a tracking code. Cleaning it also lets us spot repeats.
- **Reformat old notes.** We keep no raw copy. The existing lines can be rejoined and split again, but anyone's edits must survive.
- **Headings need care.** Today everything sits inside a `:::transcript` block. Check that LFM can render headings inside it before choosing that layout.

## 2. Bring in transcripts we already have

### Start with files

Nearly every meeting app can export `.vtt`, `.srt` or plain text. Reading those files costs nothing, needs no account and keeps private calls off any new service. The formats are described in [[Common-Dialog-and-Caption-File-Formats]].

Drop a file on the window, or right-click one in the vault. If the folder is watched, new exports turn into notes by themselves.

### Then services with a simple key

| Service | Access | Gives us | Watch out for |
|---|---|---|---|
| [Granola](https://docs.granola.ai/help-center/sharing/integrations/granola-api) | Key, Business or Enterprise plan | Summary, transcript with times, calendar details | In the documented example, speakers are only "microphone" (you) and "speaker" (everyone else). A pasted copy from the app did include names. Lists only notes that have a summary. An admin can block transcripts |
| [Fathom](https://developers.fathom.ai/faq) | Key, every plan | Transcript and summary | Keys belong to one person, so it sees only what they can see |
| [Fireflies](https://docs.fireflies.ai/introduction) | Key | Transcript and participants | Which plans include it: not checked |
| Read AI | Reported open beta | Meetings and transcripts | Unconfirmed |
| Otter | Reported Enterprise only | Transcripts | Unconfirmed; use file import |

**Granola first.** It already does the hard part, and [[Exploring-Diarization-Voice-Transcription-w-OpenSource]] concluded we should keep paying for it. Sync only new or changed notes, let the user choose which folders, and match by Granola's own id so a rename doesn't create a copy.

### Zoom, Meet, Teams and Webex

All four let software read a finished transcript. None is as easy as pasting a key.

| Service | How | What gets in the way |
|---|---|---|
| Zoom | [Cloud recording files, as VTT](https://devforum.zoom.us/t/downloading-transcripts-through-api/133255) | Needs cloud recording and transcripts on. Users report blocked downloads even with permission |
| Google Meet | [Transcript entries](https://developers.google.com/workspace/meet/api/guides/artifacts) | Entries are deleted after 30 days. The Drive copy follows Drive's rules |
| Microsoft Teams | [Transcript as VTT](https://learn.microsoft.com/en-us/graph/api/calltranscript-get) | [An admin must approve it](https://learn.microsoft.com/en-us/graph/permissions-reference), and personal accounts don't work |
| Webex | [Transcript as VTT or text](https://developer-usgov.webex.com/docs/api/v1/meeting-transcripts) | Searches may span at most 30 days |

Each one needs a registered app and a sign-in flow, and some need the vendor's approval. A plugin can't keep an app secret, because users can read its code. So we'd either run a server, which breaks "each plugin stands alone", or ask users to register their own app.

**Use file import for these**, with pasted text and a shared name for each meeting. The plan is in [[Meeting-Transcripts-And-Names]]. Services that send a bot into the call are a separate product: [Recall.ai](https://www.nylas.com/blog/best-meeting-bot-apis/) lists about $0.65 an hour, and [Vexa](https://www.meetingbaas.com/en/blog/best-meeting-bot-apis) is open source and self-hosted. A bot also changes who is in the room.

## 3. Follow channels and podcasts

### How it would find new episodes

- **YouTube:** every channel has a free feed, no key needed. We fetched one, and it listed the same CSS video.
- **Podcasts:** every show has an RSS feed with a direct audio link.
- **Podcasts with their own transcript:** some feeds include a [`podcast:transcript`](https://podcasting2.org/docs/podcast-namespace/tags/transcript) link in VTT, SRT, JSON or text. **Check this first: it's free.**

A channel could be a note, with its feed, folder and rules in the frontmatter. Then the list can be read, edited and searched like anything else in the vault.

### The problem is the bill

At [1 credit per request](https://supadata.ai/pricing), a captioned video costs 2 credits: one for its details, one for its text. Transcribing a video with no captions costs 2 credits a minute, so **an hour-long one costs 121**. The free plan has 100 a month. Basic has 300 for $60 a year, and Pro has 3,000 for $17 a month.

So the rules come before the feature:

- **New notes are listed, not transcribed,** until someone clicks. Automatic is a choice made per channel.
- **Captions only** by default.
- **A monthly limit,** and the cost shown before it's spent.
- **Nothing older than the day you followed it,** unless asked.
- **Remember what's done,** so deleting a note doesn't bring it back.
- **One device does the work.** Two synced computers would pay twice.

Obsidian plugins run only while Obsidian is open. Checking at launch and every few hours is enough. Anything always-on belongs on a server.

For back catalogs, Supadata can do [a whole channel or playlist in one batch](https://docs.supadata.ai/youtube/batch.md) at 1 credit a video. **It also charges for videos with no transcript.**

## 4. More ways to transcribe

Prices are from comparison sites in November 2026 ([1](https://lumevoice.com/blog/best-speech-to-text-api/), [2](https://audo.ai/guides/speech-to-text-api-pricing), [3](https://aquavoice.com/blog/best-speech-to-text-api)). Recheck before choosing.

| Service | About, per hour | Names speakers? | Good for |
|---|---|---|---|
| YouTube's own captions, via Supadata | 1 credit a video | No | Public video. Keep as default |
| Supadata, new transcript | 120 credits | No | Last resort |
| Groq (Whisper turbo) | $0.04 | No | Cheap bulk podcasts |
| AssemblyAI | $0.15–0.21 + $0.02 for speakers | Yes | Already built in |
| ElevenLabs Scribe | $0.20 | Not checked | Comparison test |
| Deepgram Nova-3 | $0.26–0.31 | Yes, included | Interviews |
| OpenAI `gpt-transcribe` | $0.27 | Not found | People who already have a key |
| Your own computer | Free | Not at first | Private calls |

- **Groq, OpenAI and local servers share a similar way of connecting.** The engine in [[Local-Transcription-Engine]] could cover them with a web address and a key. Test each: times and speakers differ.
- **Don't build on OpenAI's older models.** `whisper-1` and the `gpt-4o` transcribers, including the one that names speakers, are reported to shut down on 26 February 2027.
- **Feeds need this.** Hour-long podcasts through Supadata cost 120 credits each. Through Groq they cost about 4 cents.

Private recordings must never go to a paid service because the local one failed. That rule is in the spec already.

## More ideas

**Use what's in the vault**

- **Link people and tools.** Match names against existing notes and offer `[[links]]` to approve.
- **Name the speakers once.** Turn "Speaker A" into a person across the whole note, and remember it per show.
- **Fix known words.** A list such as "Cloud Code → Claude Code" applied to every transcript. Some services accept the list up front.
- **Quote with a source.** Select a passage and copy it with the title, speaker and time link. Pairs with Cite Wide.

**Get more from each transcript**

- **A summary, quotes and action items** on demand, from a model the user picks, marked as AI-written.
- **Two languages side by side,** now that we know which languages a video has.
- **Pick the language before paying,** for videos with many.

**Make it quicker**

- **Many links at once:** select a list, get a note for each, with the total cost first.
- **"Already in your vault."** Check the link before paying for it again.
- **Keep going after a restart.** Long jobs already have an id. Save it, and a closed window won't lose a paid transcript.
- **Show credits left.** Supadata can report it.
- **Transcribe audio in the vault,** including Obsidian's own recordings and phone voice memos.

## What has to change underneath

1. **Inputs other than a link.** Files and meetings need the `TranscriptionSource` change in [[Local-Transcription-Engine]].
2. **Finding is separate from transcribing.** Granola already has the text; a podcast feed has only a link. "Where it came from" and "who transcribed it" become two settings.
3. **Getting the text is separate from laying it out.** Save the raw result and the layout can change later without paying again.
4. **Keys move to Obsidian's secure storage** before we add more of them. They're plain text in the settings file today.

## Tentative direction

- **0.3: readable notes.** Sentences, chapters, time bands, clickable times, clean links, "already in your vault".
- **0.4: import.** Meeting transcripts first ([[Meeting-Transcripts-And-Names]]), then Granola, then Fathom. Keys move to secure storage.
- **0.5: follow.** A list with a button. Automatic comes after limits work.
- **Alongside:** the local engine, extended to Groq and OpenAI.

## Open questions

- Should chapters be headings, which fill the outline, or plain labels?
- Where do meetings go? Private ones probably need a folder that is never published.
- Is Stenographer the right name and home for Granola sync, or is that its own plugin?
- Which 5 to 10 channels and shows would we follow? A real list gives a real monthly cost.
- Does a podcast transcript stay private? Publishing a whole one is different from quoting it.

## Outcome

Open. When 0.3's direction is agreed, it becomes a spec.

## Related

- [[Local-Transcription-Engine]]
- [[Common-Dialog-and-Caption-File-Formats]]
- [[Exploring-Diarization-Voice-Transcription-w-OpenSource]] (in self-host-stack)
