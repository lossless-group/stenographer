---
title: "Meeting transcripts and their names"
lede: "Bring in full transcripts from Zoom, Meet, Teams and Webex, named so each one sits right beside its summary."
date_created: 2026-12-02
date_modified: 2026-12-02
date_authored_initial_draft: 2026-12-02
date_authored_current_draft: 2026-12-02
authors:
  - Michael Staton
augmented_with:
  - Claude Code on Claude Opus 5.5
at_semantic_version: 0.0.0.4
status: In-Review
tags:
  - Specification
  - Transcription
  - Meeting-Notes
  - Obsidian-Plugin
site_uuid: 617b4fb7-523d-4a4f-8549-49974f4c77b3
hex_code: m14zfd
publish: true
type: Specs
---

# Meeting transcripts and their names

## What we're building

1. Bring in a full transcript from Zoom, Google Meet, Microsoft Teams or Webex, without connecting an account.
2. Name it after the meeting, so it sits next to the summary in the folder.
3. Link the two notes to each other.

This grows out of [[Where-Stenographer-Goes-Next]].

## How we name meetings today

Recent meeting notes in our vault mostly follow one pattern: the date, the kind of meeting, then who it was with.

> `2026-11-17 Call with Acme.md`

(Names here are made up.) Each note is the summary. The full transcript isn't saved beside it.

Two things to learn from them:

- **The file's date can be wrong for the meeting.** Some notes were created one to four days after the meeting. The name needs the day it happened.
- **There is no one folder for meetings.** They live with the client or project.

## Naming

### The rule

**Every file from one meeting starts with the same name. Extra files add a label.**

```
2026-11-17 Call with Acme.md                 ← your summary, name unchanged
2026-11-17 Call with Acme - Transcript.md    ← added by Stenographer
```

Sorted by name, they land together. The label can be changed in settings. The transcript never replaces or renames the summary.

### Where the name comes from

| You start from | Name | Folder |
|---|---|---|
| An open meeting note | That note's name plus the label | The same folder |
| A file or pasted text | Suggested: `{date} {kind} with {who}`. You check it first | The folder you pick, remembered next time |

- **Date:** the day of the meeting, read from the file or its name. If it can't be found, ask. Never quietly use today.
- **Kind:** Zoom, Meet, Teams, Webex, Call or Meeting.
- **Who:** the meeting's title or its speakers, minus you.

When a file arrives and a note with the same date is already there, offer to attach to it. A matching date alone is never enough to attach without asking.

### Two styles in use

| Where | Example |
|---|---|
| Notes in the vault | `2026-11-17 Call with Acme - Transcript.md` |
| Files saved for a project | `2026-11-19_Team-Session_Transcript.vtt` |

Both are date, then name, then label. When a file already follows either one, read all three parts from its name and keep its style. Otherwise use the vault style.

### More than a transcript

A Zoom sample came with a chat file named the same way: `_Transcript` and `_Chat`. Known labels are **Transcript, Chat, Summary** and **Notes**, and anyone can add more. All of them share the `meeting` value.

An attendance list came too. It holds emails and phone numbers, so **Stenographer does not import it.**

### The links

On the transcript:

```yaml
type: "Meeting Transcript"
meeting: "2026-11-17 Call with Acme"
meeting_note: "[[2026-11-17 Call with Acme]]"
date_occurred: 2026-11-17
speakers: ["Jane Doe", "Sam Lee"]
transcript_source: "zoom"
transcript_id: "…"       # spots the same text coming in twice
publish: false
```

On the summary, one added line, and only after you agree:

```yaml
transcript: "[[2026-11-17 Call with Acme - Transcript]]"
```

- The links still find the pair if you move or rename one in Obsidian.
- `meeting` is a shared value, so a list can gather every file from one meeting: transcript, summary, actions.
- **Renaming:** when you rename a summary, offer to rename its transcript too. Never do it silently.
- **Two parts or two versions:** add `(part 2)` after the label. Keep both. If the same file comes in twice, say so and open the first one.

## Getting the transcript

### What each service gives you

| Service | Where it is | File | Who can get it |
|---|---|---|---|
| Zoom, recorded to the cloud | [Recordings](https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0064927) | VTT | Host, or anyone the host shares it with |
| Zoom, AI summary | [Recordings and Transcripts → Transcripts](https://support.zoom.com/hc/en/article?id=zm_kb&sysparm_article=KB0076632) | Download; file type not stated | Host, if the account keeps transcripts. No recording named as required |
| Google Meet | [Organizer's Drive, "Google Meet" folder](https://support.google.com/meet/answer/12849897) | Google Doc, saved as text or Word | Organizer and people they share it with. Paid plans only |
| Teams | [Chat → Recap → Transcript](https://support.microsoft.com/en-us/teams/meetings/start-stop-and-download-live-transcripts-in-microsoft-teams-meetings) | Word or VTT | Organizer and co-organizers. Others in the company can usually read but not download |
| Webex | [After the meeting](https://help.webex.com/en-us/article/r0jptm/Review-and-manage-meeting-transcripts-created-by-Webex-Assistant-for-Meetings) | VTT or text | Host, and whoever they share with |
| Webex, live captions | [Captions panel, before the call ends](https://help.webex.com/en-us/article/lctx8k) | Text | Anyone in the call, if the admin allows it. Starts when captions do |

Two separate things share similar names. Google's "Take notes for me" and Zoom's AI summary are **summaries**, not transcripts. Say which one we were given.

**Often you aren't the host, so you can't download anything.** That is why pasting matters as much as files.

### Ways in, in build order

1. **Paste.** Copy from Granola, or from the Teams or Meet page, and paste it in. Granola first, since we have a sample.
2. **Open or drop a file:** VTT, SRT or plain text.
3. **Word (`.docx`).** Teams and Meet both offer it.
4. **Watch a folder.** You choose it. New files wait in a list and are never moved or deleted.
5. **Google Meet through Drive,** later, if people want it enough to justify a sign-in.

No bots join a call, and no audio or text leaves the computer.

### Reading the file

- Teams VTT normally marks speakers with `<v Name>`. Zoom normally writes `Name: words`. Read both.
- Join back-to-back lines from one speaker into a paragraph.
- **Check the whole file arrived.** Show the start, end, word count and speakers before saving. Warn when times jump backward or the file ends mid-line.
- If some text can't be read, keep it as plain text. Never drop words.
- Keep names as given, and let you fix one once for the whole file.

### Granola, pasted

We have one real sample: 5,431 words in 120 turns. A short test script matched every line. It looks like this (made-up names):

```
Meeting Title: 2026-11-17 Call with Acme
Date: Nov 17, 2026
Meeting participants: Jane Doe

Transcript:
Sam Lee: How was your
Me: Good, thanks.
Them: Great.
```

| What we saw | What Stenographer does |
|---|---|
| A title and a date at the top | Fill in the name and date. If the title already starts with the date, don't add it twice |
| "Meeting participants" listed one person; four spoke | Build the speaker list from the turns instead |
| `Me` is whoever took the notes | Ask for your name once and use it. Keep `Me` until you've set it |
| `Them` on two turns, speaker unknown | Keep it as unknown. Never guess |
| No times anywhere | No time bands or clickable times. Don't invent them |
| 41 of 120 turns stop without end punctuation | Keep the turns as they are. Some breaks put one person's words under another's name, and we can't tell which for certain |
| Longest turn: 830 words | Break it into paragraphs at sentence ends, with the name shown once |

Because some words are under the wrong name, the note says: *Speaker names came from Granola and may be wrong.*

### Zoom, VTT file

We have one real sample: 530 captions, 9,632 words, 8 speakers, just over an hour. A short test script read every caption. It looks like this (made-up names):

```
1
00:00:00.000 --> 00:00:18.840
Sam Lee: How was your trip?
```

| What we saw | What Stenographer does |
|---|---|
| Every caption starts with `Name:` and there are no `<v>` tags | Read the name, then drop it from the text |
| Times on every caption, none out of order | Time bands work. There's no video link, so times aren't clickable |
| No title or date inside the file | Read them from the file name, or ask |
| 147 of 530 captions stop without end punctuation | Join one speaker's captions. That makes 193 turns |
| Longest turn: 970 words | Break it into paragraphs at sentence ends |
| A display name like `Sam Lee \| 17` | Keep it as the speaker. Clean it before using it in a file name or link |
| Starts mid-conversation | Normal: recording began after people were talking. Don't call it incomplete |

**The Zoom chat is a separate text file:** time, name, message. Offer to add it as its own note with the `Chat` label.

## On screen

**Commands**

- *Add transcript to this meeting note*
- *Import meeting transcript*

**One window:** paste box or file, meeting name, date, folder, speakers, a short preview, and the two file names you'll end up with. Then one button.

## Privacy

- Meeting transcripts get `publish: false` **every time**, even beside a summary that is published. One of our meeting notes is marked published today, so copying that setting would leak a full call.
- Include `speakers` only if the user wants them.
- Nothing is sent to Supadata, AssemblyAI or any AI service.

## Done when

- [ ] A real export from each of the four services comes in with every word. Compare word counts.
- [x] The Granola sample comes in with all 5,431 words and 120 turns.
- [x] The Zoom sample comes in with all 530 captions, 9,632 words and 8 speakers.
- [ ] Starting from a meeting note makes `{name} - Transcript` beside it, linked both ways.
- [ ] A file imported three days late gets the day of the meeting.
- [ ] Importing twice doesn't make a copy, and nothing is ever overwritten.
- [x] Every transcript has `publish: false`.
- [ ] It works in our vault's symlinked folders.

Built and in testing: Granola paste, VTT, SRT, Zoom chat, plain text, naming, links, rename offer. Not built: Word files, watched folders.

## Not in this version

Writing the summary, finding action items, and signing in to any service. Automatic sync from Granola and Fathom comes later and reuses this naming. Pasting from Granola **is** included.

## What we haven't checked

- **We have one sample each from Granola and Zoom.** Meet, Teams and Webex details come from help pages and general knowledge. One real export from each must come before its code. One sample may not show everything, either.
- Meet's download types come from a [third-party guide](https://scribbl.co/post/google-meet-recording-transcript).
- Whether Word files can be read without adding a library, including on phones.

## Open questions

- Label: ` - Transcript`, or something else?
- Should the summary be labeled too (`- Summary`)? This spec says no, so existing names and links stay put.
- Should a meeting with three or more files get its own folder?

## Related

- [[Where-Stenographer-Goes-Next]]
- [[Local-Transcription-Engine]]
- [[Common-Dialog-and-Caption-File-Formats]]
