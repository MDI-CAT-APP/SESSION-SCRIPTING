# Session Script Bot

**Session Activities Survey** is the phone app observers use while they sit in a conference session. Session Script Bot is this project: the app, the on-phone archive, and the coordinator summary tool. The other two apps are **Break Conversation Survey** (`/pauze/`) and **New Contacts Survey** (`/interview/`).

Up to four observers can each keep their own log. Nothing is uploaded by itself. The phone stores every session, writes a text report and a spreadsheet, and the observer sends both files to [maarten.vanneste@meetingsupport.org](mailto:maarten.vanneste@meetingsupport.org).

## Record a session

Open `index.html` on the phone, or run the optional server below and open that address.

1. The session page scrolls. At the top, **This gathering** starts collapsed. It holds the **gathering name**, **location**, and **your name**. The next new session on this phone starts with the last ones you used. Tap the card to open it. Below that, **Session details** also starts collapsed: **session title**, **speaker name(s)** (separate names by a comma; a new line, semicolon, or “and” also works), **planned start**, **planned length in minutes** (90, 60, 45, 30, or another number), **Est. nr. of participants at start**, **room layout**, then **planned end**, **room name**, and any **pre-defined session format**. With two or more speakers, choose a **multi speaker format**: Panel, Serial presentations, or Presentations plus closing-panel. Every field is optional. The heading shows how many of the six main fields are still empty, and each change is saved on the phone, including after the session has started.
2. The activity tiles are on the same page. Tap one to start timing. That first tap is the actual start, and the first activity begins then. Each later tap ends the activity that was running and starts the next one.

Each activity is Passive, Active, Interactive, or Unclassified. Introduction, Presentation, Interview, Participant question, Q&A, Closing remarks, and Plenary feedback are Passive. Survey, Writing, Reading, Drawing, Drawing solo, Drawing in groups, Vote: with device, Vote: show of hands, Game, Game solo, Game in groups, Physical activity, and Other activity labelled Voting or Dancing, are Active. Watch video, Panel, Panel interview, Panel discussion, Panel debate, Eating, and Drinking are Passive. Older files may still say Typing text on device, Watching a video, Panel, or Panel discussion / panel debate. Panel and Panel discussion / panel debate are kept as Panel discussion. Feedback, Participant feedback, Participants feedback, and Participants feedback plenary are kept as Plenary feedback. Conversations (CAT) is Interactive. Any other Other activity text is Unclassified. There is no separate break, voting, or setup button.

Activities: Introduction, Presentation, Interview, Participant question, Conversations (CAT), Plenary feedback, Q&A, Watch video, Writing, Reading, Drawing solo, Drawing in groups, Vote: with device, Vote: show of hands, Panel, Panel interview, Panel discussion, Panel debate, Game solo, Game in groups, Physical activity, Survey, Closing remarks, Eating, Drinking, Dancing, Live performance, and Other activity. Other activity is the last button. Older logs stored CAT as Conversation and Plenary feedback as Feedback. Tapping an activity starts it at once. Writing, Reading, Drawing solo, and Drawing in groups start on the first tap. Older logs that say Drawing or Game stay those names. Eating, Drinking, Dancing, and Live performance are their own buttons. Other activity asks for a name: OK logs it as `Other: …`, and Cancel or an empty name logs nothing. Panel, Panel interview, Panel discussion, Panel debate, Game, Physical activity, and Watch video are their own buttons. Older logs that say `Other activity: …` stay that way. Older logs that stored those names inside Other activity still count. Older logs that stored Drawing, Writing, or Reading inside Other activity are kept as those activities.

The on-screen log is a dense list: one 13px line per activity, with its start time, name, and length. It does not show an end time. A running line shows the live length. A note or group size is shortened on that same line. The full text and group size are in Edit. In the text report and on the ended page, a start is `14h30`, a length is `12min34` (or `1h05min09` past an hour). Planned start and planned end are optional clock times. The effective start is the first activity, and the effective end is the time the session was closed. Minutes late is the effective time minus the planned time: positive is late, negative is early, and the line is `-` when a planned time was not set.

A second tap on the same activity within 2 seconds is ignored. **Undo last tap** removes the last activity and starts the previous one again.

**Note** on the running card opens an optional note for the activity that is running. You can skip it or save it, and you can change it later from Edit. The note is kept in the archive and in the TXT and CSV files.

**Edit** on a line can change the activity, the note, and the group size. **Delete line** asks you to confirm, then removes that line and keeps the timeline continuous: the previous line extends to the next line’s start. If you delete the line that is still running, the previous line is running again.

Conversations (CAT) has **CAT group size avg estimate**: 2, 3, 4, 5, or 6 on the note sheet. While it is running, the card also has **Estimated average group size** (2–8) and an optional **Topic or task for conversation**. Older logs can still carry another number or plenary, and those values stay in the exports. Other activity has the same optional group-size choices: 2, 3, 4, 5, 6, 7, or 8.

The log is saved on the phone as you go. Reloading the page does not clear it.

## End a session

**End session** is the bar at the bottom of the timing screen. It stays off until the first activity. If session title, speakers, planned start, planned duration, the starting participant estimate, or room layout is still empty, one sheet lists those fields. **Fill in now** opens Session details on the first empty field. **Close anyway** continues. The next sheet asks **After the session closed**.

A slider runs from 0 to 100 in steps of 10, starting at 50. The thumb is the share who stayed talking: green fills from the left up to the thumb, and the red remainder is who left right away. The readout sits above the slider, stayed in green and left-right-away in red. A comment is optional. **Estimated participants (at close)** starts from the setup estimate. Saving it keeps that estimate and stores the end count separately.

**Save** stores the slider, the comment, and the end-of-session count, then ends the session. **Skip** ends the session and stores none of that. **Cancel** leaves the session running.

When you confirm, the running activity ends and the session is archived on the phone. Ending also saves the two files. On a computer or Android phone the text report downloads first, and the spreadsheet about one second later. On an iPhone the share sheet opens with both files. Ending does not show a saved-files message. **Email to Maarten** and **Share** are unchanged:

`YYMMDD_Session-Title_Firstname.txt`
`YYMMDD_Session-Title_Firstname.csv`

Example: `261128_Opening-Keynote_Maarten.txt`. The first name is the first word of the observer field. If the title is empty the name uses `session`. If the observer field is empty, that part is left off.

The report lists every activity and these totals, with the share of the session. A category is left out when its time is 0 seconds. The ended totals and the text report use:

- Presentation (including introduction and closing remarks)
- Conversations (CAT)
- Plenary feedback
- Q&A (including participant questions)
- Survey
- Other (including Drawing)

The on-screen label is **Presentation (incl. introduction, closing remarks)**. Closing remarks has no separate total row. The Past sessions chart still lists each activity that has time, including Closing remarks on its own.

It also includes the average group size (only activities that have one) and what happened after the session closed. An older session that still has a written answer shows that answer. A skipped answer is shown as —.

## Email to Maarten

**Email to Maarten** shares the CSV and the TXT together. The share title and text include `maarten.vanneste@meetingsupport.org`.

If the phone cannot share files, Mail opens with the text report in the body. Attach the CSV yourself. The app names the file to attach.

Share and New session sit on the same card as Email to Maarten. Ending a session keeps it on the phone and shows those buttons. Email and Share send the same files again.

## Past sessions

**Past** lists every session kept on this phone. Open one to read it, export it again, or email it.

**New session** never deletes an existing session. A session you did not export is still in the list.

**Delete** removes one session from this phone, and only after you confirm. Files you already saved in Downloads or Files are not removed.

## Spreadsheet columns

Every observer's CSV uses the same header, so files from several rooms can be stacked:

| Column | Meaning |
| --- | --- |
| session | Session title. `-` when empty |
| observer | Observer name. `-` when empty |
| estimated_participants | Optional whole number. `-` when empty. Repeated on every row. Saving the end-of-session count does not change this column. Older files may leave this blank |
| left_right_away_pct | Share who left right away, 0–100, when the slider was moved. `-` when the session was saved without moving it. Blank when the question was skipped or the session still has an older written answer. Repeated on every row |
| room_name | Room name. `-` when empty. Repeated on every row of that session |
| room_speakers | Speaker names, separated by `; `. `-` when empty |
| segment_type | Introduction, Presentation, Conversations (CAT), Participant question, Q&A, Plenary feedback, Writing, Reading, Drawing, Survey, Vote: with device, Vote: show of hands, Closing remarks, or Other activity. Older files may say Conversation for CAT, and Feedback, Participant feedback, Participants feedback, or Participants feedback plenary for Plenary feedback. Older Writing, Reading, and Drawing lines may be Other activity, with that name in the note |
| start | Local activity start, `YYYY-MM-DD HH:MM` |
| duration_seconds | Whole seconds |
| group_size | Empty, or a whole number. Empty when the group size avg is plenary |
| group_size_avg | Empty, a whole number, or `plenary` (the whole room) |
| note | Optional note. For Other activity this is the description, then ` - `, then the note |
| conversation_topic_task | Optional topic or task for a Conversations (CAT) line. Empty on other rows. Older files may omit this column |
| room_layout | Room layouts, separated by commas. Other includes its description, for example `Other (U-shape)`. `-` when none was chosen. Repeated on every row. Older files may omit this column or leave it blank |
| planned_length_min | Planned length in whole minutes. `-` when none was chosen. Repeated on every row. Older files may omit this column or leave it blank |
| session_end | When the session was closed, local ISO time `YYYY-MM-DDTHH:MM:SS`. Repeated on every row. Empty while the session is still running, and empty on older sessions that never stored a close time. Older files may use `YYYY-MM-DD HH:MM:SS`, omit this column, or still include a per-activity `end` column |
| engagement | Passive, Active, Interactive, or Unclassified. One value per activity row. Older files may omit this column |
| planned_start | Planned start, `YYYY-MM-DD HH:MM`, including the date. Repeated on every row. `-` when no planned start was set. Older files may omit this column or leave it blank |
| planned_end | Planned end, `YYYY-MM-DD HH:MM`, including the date. Repeated on every row. `-` when no planned end was set. Older files may omit this column or leave it blank |
| session_start | Effective start, local ISO time `YYYY-MM-DDTHH:MM:SS`. Repeated on every row. Empty when the session has no activity. Older files may omit this column |
| start_delay_min | Effective start minus planned start, in whole minutes. Positive is late, negative is early. Empty when either time is missing. Repeated on every row. Older files may omit this column |
| end_delay_min | Effective end minus planned end, in whole minutes. Positive is late, negative is early. Empty when either time is missing. Repeated on every row. Older files may omit this column |
| participants_end | Estimated participants (at close). `-` when that question was skipped. Repeated on every row. Older files may omit this column or leave it blank |
| session_format | Panel, Serial presentations, or Presentations plus closing-panel when there are two or more speakers. `-` otherwise. Older files may say Presentations plus end panel, omit this column, or leave it blank |
| conference_name | Gathering name. Repeated on every row. `-` when none was entered. The column name stays `conference_name`. Older files may omit this column or leave it blank |
| location | Region. `-` when none was chosen. Repeated on every row. Older files may omit this column or leave it blank |
| loud_music | `yes` when Drinking was marked Loud music. Empty on every other activity row. Older files may omit this column |
| predefined_format | Pre-defined session format, when the programme already names one. `-` otherwise. Repeated on every row. Older files may omit this column or leave it blank |

The file is UTF-8 with a byte order mark so Excel opens the text correctly.

## Combine the spreadsheets

After the CSV files are in one folder on your computer:

```bash
python3 tools/combine.py /path/to/csv-folder
```

That writes `/path/to/csv-folder/session-script-summary.csv`. To choose the file:

```bash
python3 tools/combine.py /path/to/csv-folder -o /path/to/session-script-summary.csv
```

Python 3 only. No packages to install.

The summary is one sheet with a `section` column:

- **segment_type** — each activity across all files, including Plenary feedback and Closing remarks: count, total seconds, average seconds, share of all recorded time, average group size, and how many lines were plenary
- **bucket** — the same roll-up the phone report uses (presentation includes introduction and closing remarks, Plenary feedback is its own total, Q&A includes participant questions)
- **session** — one row per exported session: total time, average group size, room name, the setup estimate, the end-of-session participant count when the CSV has it, and the average left-right-away and stayed-talking shares when the CSV has them
- **session_segment** — each activity inside one session, with that session's share of time
- **total** — everything added together, including the average of those shares across sessions that recorded one

`share_of_time_percent` is a number such as `46.7`. Within each section the shares are rounded to one decimal and adjusted so they add up to 100.

## Optional server

The app does not need a server. On a venue Wi-Fi network you can still run `server.py` so phones open the app from one Mac and, if you want, send a copy into the `reports` folder.

```bash
python3 server.py
```

Then open `http://127.0.0.1:8080/` on the Mac. Phones on the same Wi-Fi open `http://YOUR-MAC-IP:8080/`. Find the address with `ipconfig getifaddr en0` (try `en1` if that prints nothing). Another port: `PORT=9090 python3 server.py`.

**Send to server** appears only when the app was opened from that server. It stores the TXT and the CSV. Stop the server with Ctrl+C.

Opening `index.html` directly also works. The offline install (service worker) needs `http://` or `https://`.

## Files

- `index.html`, `styles.css`, `app.js` — Session Activities Survey
- `pauze/` — Break Conversation Survey
- `interview/` — New Contacts Survey
- `manifest.json`, `sw.js`, `icons/` — installable app
- `tools/combine.py` — coordinator summary
- `server.py` — optional collector
- `reports/` — files sent to the optional server
