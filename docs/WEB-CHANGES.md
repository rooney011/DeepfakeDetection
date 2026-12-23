# Visible changes to the web screens, 22 December 2026

For Pavan. Claude Code connected your screens to the engine and the model server (commit ed2d3c4). Your layout, colours and type were kept. This is every change you can see, so you can restyle or undo any of it. The logic lives in `web/src/lib/`.

## Things to decide or redesign

- **Screen for the person being checked** (`/m/person#join=CODE`): put together from your `m/person` parts, with the heading "Live check". Please design it properly.
- **`/caller`** (opened by the Android pop-up) now shows your phone caller screen, not the website layout. Please confirm.
- **Caller question 1** merges OTP, CVV or PIN, card number and installing an app. The engine gives each its own reason, so a small "Which did they ask for?" row was added. Keep it, or redesign question 1.
- **Warning signs** (money, a link, staying on the call, police): the engine can use them, but the page does not ask yet. Your "These add a warning" card is text only.
- **Dashboard status text** is out of date: "What is built" still says Voice model "Not connected", Live check and Android pop-up "Not started", and the "Check a person" card says "Not built yet". The wording is yours to choose.
- **Page words in Telugu and Hindi:** the engine's sentences are translated (drafts), but words the pages add (progress lines, labels, status chips, caller answer words) are English only.
- **Stopping a file check** saves no report and shows "Stopped. No report was saved." A stopped or abandoned live check is saved (Inconclusive). Say if you want either changed.
- **Download PDF and Share** on the report screens are not connected yet.
- **App name** in the install manifest is MORPHEUS, from your layout. The product name is not decided (CLAUDE.md). The install description now reads "Checks photos, voice notes, short videos, live calls and callers for signs of manipulation or a scam."

## File check, results and reports

- /check-file and /m/file: 'Choose a file' now opens the file picker (on the phone it was a link to /m/result; it is now a button with the same style). The drop area accepts dropped files on both. A hidden file input was added.
- /m/file: 'Take a photo' opens the camera (a hidden input with capture=environment) and is disabled while a check runs.
- While a check runs, the drop-area title reads 'Checking your photo', 'Checking your voice note' or 'Checking your video'. The grey line under it shows progress: 'Loading the photo model. The first time takes a while.', 'Checking the photo.', 'Sending the voice note to our server. This takes a few seconds.', then '<Test name>: <engine finding> Likelihood 0.41.' after each step.
- While a check runs, the white 'Choose a file' button reads 'Stop the check'. After stopping, the line reads 'Stopped. No report was saved.'
- Errors appear in the same grey line: 'This file cannot be checked. Choose a photo, voice note or short video.', the engine's 'This photo could not be opened in this browser.', 'The file is larger than 25 MB.' and the photo-model load errors.
- The consent checkbox is now controlled, starts unticked, and is disabled (browser grey) while a check runs. When it is ticked, the line under the drop title reads: 'A photo is tested on this phone first. With your consent, a photo with a face, a voice note or a video also goes to our server, which deletes it after the test.'
- 'What we can test today' pills for Voice note and Short video now come live from the server's /health: 'Ready' in the cyan pill style, 'Loading' or 'Not connected' in the yellow style. Short video's grey 'Not started' pill is gone. The Photo pill is unchanged.
- /m/result: title by kind (Photo check, Voice note check, Video check, Live check). Answer label in the answer colour (#FFCB3D, #0BEBE9 or #f4f4f5, the colours already used for the three answers on /check-file), with the engine's reason underneath. Likelihood value and a likelihood line drawn from the steps. One row per step with the engine's finding. The step-list heading is 'Tests, all on this phone', 'Tests on this phone and our server', 'Tests on our server' or 'Tests'. Next step comes from the report, and 'Open the report' goes to /m/report?id=. Step names keep to one line (whiteSpace nowrap) so 'Face-swap test' does not break into three lines.
- /m/report and /reports: rows are Answer, Reason (new row in the same row style), Likelihood, Type (replaces 'File', because file names are not kept), Checked, Step 1..n as '<Test name>: <finding>', and Next step. Full SHA-256 fingerprint: on /m/report the span gained minWidth 0 and overflowWrap anywhere so 64 characters wrap. A live report shows 'None. A live check has no file.'
- On every report screen, the Sample pill, chip and top notice appear only when isSample(report) is true, or on Pavan's fixed sample. With a sample report, '(Sample)' is added after the answer, the likelihood and each sample step.
- /reports Language card: the Telugu and Hindi radios are enabled and save the choice (setLanguage). Their status text changes from 'Not started' to 'Draft'.
- /checks: the table lists this device's saved reports. The first column header reads 'Report' with an 'Open report' link per row (it stays 'File' on the sample rows). The When, Type, Answer, Likelihood, Next step and short Fingerprint columns are live. The 'Checks shown' count and its note are live ('None are samples', 'It is a sample', 'All four are samples', '2 of 5 are samples'). The All/Photo/Voice/Video chips now filter, and the active one takes the existing 'All' style. Top notice: 'Every row on this page is a sample.' or 'Rows marked Sample are samples.', or none.
- Dashboard (/): when a report exists, it replaces the sample check:
  - the title follows the kind, with the short fingerprint beside it;
  - the chips show Sample (if any step is a sample), the type, 'Ran on this phone' if a test ran on the device, and 'Nothing uploaded' or 'Sent to our server with consent';
  - the answer card's header reads 'Latest check' instead of 'Sample check';
  - answer, reason, likelihood, the likelihood line, 'Tests run N in X s' with test names, and the full fingerprint are live;
  - the step cards come from the report, with top borders #FFC21A, #FFC940 or #6f6f78 by sign;
  - the step-log table, including its Stop row, comes from the report;
  - top notice: 'Latest check shown. Model numbers are measured.' (with 'It is a sample.' when isSample).
  Measured model numbers, 'What is built' and 'Limits' are unchanged.
- Screens that read saved reports show their cards a moment after the page loads, because reports are read from this device in an effect. This avoids flashing the sample before a real report appears.

## Live check and caller check

- /check-person: the "Not built yet" chip now shows the call status: No call yet, Opening the call, Waiting for the other person, Connecting, On the call, Check running, Call ended. "No results measured yet" is unchanged.
- /check-person: the other person's video fills the glass panel behind Pavan's corner brackets (cover fit, same 20px corners). A hidden audio element plays their sound. "The other person's face is tracked here" shows only while there is no video; otherwise the box shows nothing, or the call's end reason or the camera error when there is one.
- /check-person: the Step 1 and Step 2 cards turn their top line white (Pavan's #ffffff) while that move runs. Once the move is done, its label is replaced by the engine's finding, and the caption reads "Step 1 · Sample".
- /check-person: the likelihood card shows a percentage after each step instead of "No result yet", and its caption reads "Likelihood after each step · Sample".
- /check-person: new card at the top of the right column (copies glassCard; the large text copies the page heading style). During a check it shows "Asking them now" and the current instruction. Afterwards it shows "Result · Sample", the answer from ANSWER_LABELS, the reason and the next step.
- /check-person: the "Your link" card shows the real link instead of [YOUR LINK]. "Copy link" works and shows "Copied" or "Could not copy" for 2 seconds. Next to it, in the same white Copy-link style: "Start the call"; "Start the check" or "Stop the check" once connected; "Hang up" while in a call. A new link appears after each call ends.
- /m/person (checker on a phone): the header pill shows the call status instead of "Not built yet". Video in the 220px box. Same step-card highlight, findings and Sample marks, likelihood % · Sample. An "Asking them now" / "Result" card (mobileCard) above the link card. The link text now wraps (overflow-wrap added, because a real link is long). Copy link works; Share opens the phone's share sheet and falls back to copying. A second button row: Start the call / Start the check / Stop the check (white) and Hang up (Pavan's Share style).
- /m/person#join=CODE (new screen for the person being checked, built from m/person's own parts): heading "Live check", status pill, own camera mirrored in the box ("Your camera shows here" until it starts), Step 1 and Step 2 cards with no likelihood card, and a "This call" card. That card says "Your camera and microphone go straight to the person who sent this link. We do not record the call.", then during a check "A check is running. Follow the instructions here." with the instruction in large text, then "The check is over." Buttons: Join the call (white) / Leave the call (Share style).
- /check-caller and /m/caller: the result now comes from checkCaller. The engine's reasons are shown one per line in Pavan's reason style. Pavan's answer words ("Likely a scam", "Cannot confirm this caller") and colours are kept.
- /check-caller and /m/caller: after "Yes" to question 1, a new row "Which did they ask for?" offers four toggles: OTP, CVV or PIN, Card number, Install an app. They use the Yes/No button style, but with side padding so the longer labels fit (on the phone the row wraps). Until one is picked, the result says "Pick what they asked for."
- /check-caller and /m/caller: the yellow dashed 1600 warning box appears only when the engine gives its 1600 warning, and shows the engine's sentence instead of Pavan's "Commercial banks had to move service calls..." text. With a real 1600 number from the pop-up, no box appears.
- /check-caller and /m/caller: once there is a result, the next-step card shows the engine's sentence (it now ends with a full stop). Reasons, warning and next step appear in Telugu or Hindi when set; the answer words stay in English.
- /check-caller: the "On your phone" card now says "Not yet tried on a phone." instead of "Not built yet."
- /caller (the page the Android pop-up opens) now shows Pavan's phone caller screen (m/caller) instead of the website layout with its 256px sidebar.

## Settings, More, Help and offline

- Settings, Privacy: 'Send media to our server for face and voice tests' is now greyed out and always off. Its line now reads 'Off until you agree. We ask on the check screen, for each file.' Before, it was a box you could tick that did nothing.
- Settings, Privacy: new last row 'Past checks on this device' showing 'N kept. Answers and fingerprints only, never the files.', with a 'Clear past checks' pill button (the filter-pill style from the checks page).
- Settings, Caller check: the pop-up row's line now reads 'Android 10 or newer. Turn it on in our Android app.' instead of 'Not built yet.'
- Settings, Report: 'Let AI reword the report' is greyed out, and its line adds 'Not built yet: a fixed template writes every report.'
- Settings, Report: 'Add the file fingerprint (SHA-256)' is ticked and greyed out, with 'Always on.' added, because every report shows the fingerprint.
- Settings, Language: the Telugu and Hindi choices now work and are saved. Under each it says 'Draft. Report text only' instead of 'Not started'.
- Settings: new 'Model server' card at the bottom of the right column. It has a 'Server address' label and one line of explanation, a text box styled like the top bar's search box (shows the default address as a hint), a 'Save' pill, a note when an address is refused or saved, and a live status line such as 'Connected. Face-swap test ready, voice test ready.' or 'Could not reach the model server. The photo test still runs on this device.'
- More (phone): the 'Models' row now opens /help#models.
- More, Privacy: 'Send media to our server' is greyed out and always off. Its line reads 'Off until you agree. Asked on the check screen, for each file'.
- More, Privacy: the pop-up row's line reads 'Android 10 or newer. Turn it on in our Android app', and the row now has a divider under it.
- More, Privacy: new last row 'Past checks on this phone' showing 'N kept. Answers and fingerprints only', with a 'Clear' pill.
- More, Report: 'Let AI reword the report' is greyed out, with 'Not built yet. It never decides the answer'.
- More, Language card: the right-hand text now reads 'Telugu and Hindi are drafts'. Three choice rows were added under it (English 'Ready', Telugu and Hindi 'Draft, report text only') in the Privacy card's row style.
- More: new 'Model server' card at the bottom, the same as on Settings, in the phone card style.
- Help: the answer names and the 0.90 and 0.10 limits now come from the engine. The text on screen is unchanged.
- Help: new 'Models' section at the bottom, 'What each one can and cannot do', with five cards in the page's own card style: Photo test, Stability test, Face-swap test, Voice test and Live check. Each says where the test runs and its limits.
- Website side menu: 'Models' now opens /help#models. Before, it went to a page that does not exist.
- Browser bar colour is black on Android. The site can be installed as an app called 'MORPHEUS' that opens on /m. Its icon is the side-menu logo (same shapes and colours) on the same dark tile.
- Production builds only: after one online visit, every page and the photo check work in airplane mode. A page that was never saved shows a plain dark note: 'This page is not on this phone yet. Open it once while online, and it will work offline after that.'
- Not on screen: on the first online visit the phone downloads about 75 MB in the background (photo model, onnxruntime, MediaPipe and the two .task files).

## Changed by Claude Code after the builders

- `/caller`, `/check-caller`, `/m/caller`: the number from the pop-up is removed from the address bar as soon as it is read. Nothing changes on screen.
- Live check: when the other person leaves partway, the result card now reads "The other person left the call before the check finished. That is a warning, not proof." with the next step "Do not act on anything from this call until you can check with the person another way."
- Voice results show "Sample" until the voice test is fitted on our own recordings.

## Changed on 23 December (review fixes and team decisions)

- `/check-person` and `/m/person` (checker): new line in the "Your link" card, in the card's existing grey line style: "During the call, your camera and microphone go to the other person. We do not record the call." (team decision: the checker's video stays on, with a notice). Restyle or move it as you like.
- Dashboard chips: "Sent to our server with consent" now shows only when a server test finished. When a server test was tried but failed, the chip reads "Server test did not finish" (new wording, yours to change). Otherwise "Nothing uploaded".
- Check a file: the progress line under the picker can end in "(Sample)", after the finding and after the likelihood, for example "Voice test: ... (Sample) Likelihood 1.00 (Sample)."
- Check a file: Stop while the photo model is still downloading now shows "Stopped. No report was saved." at once, and the picker is ready again.
- Report screens (`/reports`, `/m/result`, `/m/report`): a link with an id that is not on this device shows the fixed sample (marked "Sample") instead of the latest real report. A line such as "This report is not on this device" would be clearer; wording and placement are yours.
- Check a person, both sides: Hang up or Leave while the camera is still opening goes back to "No call yet". A broken join link no longer asks for the camera; it shows the same "This call link is not valid. Ask for a new link." as before.
- Caller check: a new caller link (even from the same number) clears the pressed buttons, the picks and the result card.
- With site storage blocked, every page opens (some showed "Application error" before). Settings are then not saved.

## Added on 23 December: "Check what was said"

A judge asked for it. A video or voice note goes, with consent, to our server, which writes down what was said, picks out the claims that can be checked, and has Google's Gemini AI read the web for each one. The result is separate from the fake check and is never saved. The two new pages copy the caller-check pages' cards, inline styles and class names, and the file-check pages' drop area and consent box. Nothing here is designed: restyle, move or reword any of it. The logic is in `web/src/lib/said.ts`.

- **Menus:** neither the website side menu nor the phone bottom bar has an entry for it yet. That is your call. Today it is reached only from the link on the file-check pages (next items). Both new pages highlight "Check a file" in the menu.
- `/check-file`: one new link under the consent card, "Check what was said in a video or voice note", in the site's plain link style (grey, white on hover). Nothing else on the page changed.
- `/m/file`: one new link under the consent card with the same text, in your "Take a photo" button style, full width, text centred so it wraps neatly. Nothing else on the page changed.
- New website page `/check-said` (layout of `/check-caller`):
  - heading "Check what was said" with the grey line beside it: "This checks the words, not whether the video is fake. A fake video can say something correct, and a real person can be wrong.";
  - one chip "Needs our server" (the "Works on this page" chip style);
  - left column: the drop area from `/check-file` (title "Choose a video or voice note", then the file name once one is chosen, "Checking what was said" while running; the file name wraps with overflowWrap anywhere), with two buttons: "Choose a file" (the caller page's Yes/No button style) and "Check" (the white button; "Stop the check" while running);
  - the consent card from `/check-file`, unticked when the page opens: "Send it to our server and to Google's Gemini AI, which writes down the words and reads the web." with the grey line "Off until you agree. The server deletes the file after the check.";
  - after a check: a "What was said" card with the words, then one card per claim: "Claim 1", a yellow "Read by AI" pill (the report screens' Sample pill), the claim in English, "Words in the file: ..." (the original words), the answer, the reason, "Sources" and the source links (site names, 13px, open in a new tab), or "No sources came back for this claim.";
  - right column: "Next step, always" card, "Open the sources and read them yourself before you share or act on it.", and a "Read by AI" card: "Google's Gemini AI writes down the words, picks the claims and reads the web for each one. It can miss or misread things."
- New phone page `/m/said` (layout of `/m/caller`): the same parts in one column, with the heading, then the "This checks the words..." line in 12px grey under it, the drop area from `/m/file` with "Choose a file" (your "Take a photo" style) and "Check" (white), the consent card, the result cards (phone Sample pill size for "Read by AI"; source links are 44px tall for a thumb), and the "Next step, always" card at the bottom, as on `/m/caller`.
- Answer labels, only these three: "Sources contradict this" in the "Likely a scam" yellow (#FFCB3D), "Sources support this" in the cyan of "No sign of manipulation found" (#0BEBE9), "Cannot confirm" in the "Cannot confirm this caller" white (#f4f4f5). Never "true", "false", "real", "lying" or "genuine".
- If the server marks the answer as a sample, a yellow "Sample" pill appears on the "What was said" card and on every claim card.
- Lines under the drop area (the same grey line as the file check): "A video or voice note of up to 25 MB. Nothing is sent until you tick the box and press Check.", "Tick the box to agree, then press Check.", "Press Check to send it.", progress "Writing down what was said and reading the web. This can take a minute.", "Stopping the check.", "Stopped. Nothing is shown.", "Choose a video or voice note first.", "This file cannot be checked. Choose a video or voice note.", "Tick the box to agree first. Nothing was sent.", "We did not hear any speech in this file.", "We heard speech, but nothing in it can be checked against public sources." (these two appear in the "What was said" card), and the server's own error sentences, such as "The check of what was said is not set up on this server." and "The check did not finish. Please try again."
- Words on these pages are English only.

## Added on 23 December, about 4 am: changes Aneesh asked for

Aneesh asked for these directly, so they were made without waiting for a design. Each one reuses your existing cards, buttons and styles. Change anything you like.

### File check, report and settings

- `/check-file`: starting a check opens a window over the page: a centred glass card on a dimmed backdrop `rgba(7,7,7,.72)`, card background `rgba(18,18,20,.82)` (the value from the phone's bottom bar), 24px padding. It shows a 20px heading "Checking your photo / voice note / video", the file name (13px #9a9aa3), the same progress line as before (13px #c9c9cf) and the white "Stop the check" button. Stop closes it at once; the drop area then shows "Stopped. No report was saved." as before.
- `/check-file`: when the report is saved, the window's heading reads "Report generated" with the answer label under it (18px, the answer's colour, "(Sample)" added when it is one) and a white "Open the report" button. The report opens after 1.5 seconds or when the button is pressed.
- `/check-file`: a refused file or an error shows the window with the heading "Could not check this file" (new words), the file name, the existing error line and a white "Close" button. Escape also closes it. Nothing navigates.
- `/reports`: the "How the words are written" card is removed.
- `/reports`: "Download PDF" now downloads `report-<first 8 of the fingerprint>.pdf`, made in the browser with nothing uploaded. With the sample report (before any check) the button is hidden and the line reads "Check a file first to get a PDF of its report." With Telugu or Hindi chosen, a new line "The PDF is in English." appears under it. On failure: "The PDF could not be made on this device."
- `/m/report`: "Download PDF" works the same way. With the sample report the button is disabled (it has no disabled style, so it looks the same). New lines under "A first assessment…": "The PDF is in English." and "The PDF could not be made on this phone."
- The PDF itself: white A4, black Helvetica text with grey labels and thin grey lines between rows, Courier for the fingerprint. The answer colours are not used, because yellow and cyan cannot be read on white.
- `/settings`: "Send media to our server for face and voice tests" is now a working switch. Its line reads "Off until you turn it on. When on, the box on Check a file starts ticked, and you can untick it for any file." The same switch on `/m/more`. With storage blocked, a line "This browser blocks saving settings, so it stays off." appears under it.
- `/check-file` and `/m/file`: the consent box starts ticked when that setting is on.
- Switches that stay disabled, because nothing real is behind them or they are fixed rules: "Never keep uploaded media", "Never log phone numbers", "Never show the word Spam", "Add the file fingerprint" (all ticked), "Pop-up on unknown calls" (only the Android app can switch it) and "Let AI reword the report" (not built).
- `/m/more`: the "Models" link goes to `/models` instead of `/help#models`.

### Sidebar and top bar (every website page)

- The user chip reads "Pavan" (or the name saved on the Profile page) instead of "Charan", and the avatar letter follows the name. The line under it stays "Build lead": change it if that is wrong.
- The user chip is now a link to `/profile`. It has the nav hover background, and the active nav pill on `/profile`. The chip area is 8px taller, so the bottom nav items sit 8px higher.
- The sidebar's "Models" link goes to `/models` instead of `/help#models`.
- The bell opens a drawer under it: 340px wide, radius 16, dark glass `rgba(10,10,11,.88)` with blur 24 (the sidebar's background), the glass card border and shadow. Header line "Finished checks on this device", then up to 6 lines, each "<Kind> check: <answer in its colour>" with the time in grey 12px, then "See all checks". Empty: "No notifications yet. Finished checks appear here." Only checks saved on the device are shown, never made-up ones.
- The search box opens a drawer under it in the same style. Header "Checks saved on this device, newest first". Each row: the short fingerprint in Geist Mono 13px, then "<answer in colour> · <Kind> check, <time>" in grey 12px. Typing narrows the list; arrow keys and Enter work. Messages: "No checks saved on this device yet. Check a file and its fingerprint appears here." and "No saved check has this fingerprint."

### Dashboard (`/`)

- The "Step log / What is built / Limits" tab strip is removed, with the "What works today" table and the "What this cannot tell you" list. The step log is always shown. Its card padding changed from 8px 22px 22px to 22px.
- Photo model card: "Measured 23 Dec 2026", 95% / 96% / 86% with matching bar widths, and side notes "Open model alone: 75% / 76% / 57%". The model was replaced, so the old numbers (90 / 88 / 76) were no longer true.
- Pills under the check's title: on a saved check the type pill opens that check's report and "Ran on this phone" jumps to the step log (both with a hover tooltip). "Nothing uploaded" (and the other upload states) and "Sample" are labels only and lost the hover lift, because they have nothing honest to open.
- The "Check a person" card's pill reads "No results measured yet" instead of "Not built yet" (the live check is built; the same words as on `/check-person`).

### New page `/models`

- Header "Models" with "What each one can and cannot do, measured on our own data". A live server line with a "Check again" pill button.
- Sections: "Photo model" (date, photo count, the table of right answers and real photos called AI-made, limits), "On our server" (voice and face-swap cards with live Ready / Loading / Server not reachable pills), "Other checks" (Live check with no number, Check what was said) and "Targets for the final" ("These are targets, not results").
- Reuses the glass cards, the `.t` table, the status pills, the dashboard's big-number rows and the help page's header style. Every number comes from `web/src/lib/modelFacts.ts`, which the dashboard card also reads.

### New page `/profile`

- Header "Profile" with "Saved on this device only. There is no account and nothing is sent."
- Card "You": a Name input in the Settings address style, a Save pill, a status line, and Team "Heart Pirates".
- Card "Checks saved on this device": the total in large type, one row per answer in the answer colours with its count, and "Open Checks" / "Open Settings" pill links.

### Help page

- The voice line now reads "Its score was fitted on our own voices on 23 Dec 2026. Two new clips were still not told apart. Clips must be 2 to 60 seconds long."

### Rule words (23 December, 4:30 am)

- `/check-file` and `/help`, the "Likely manipulated" answer card: the line now ends "…and a second test agrees. A strong voice sign needs no second test." (team decision by Aneesh: the voice test has no second test, so a strong voice sign now gives "Likely manipulated" on its own).

## Added on 23 December, about 5 am: voice test in the live call, and both cameras on both sides

Aneesh asked for both after the first real test with a phone. Each reuses your existing markup and styles.

- `/check-person`: a new glass card under "Your link" with the file check's tick-box markup. Label "Also test their voice on our server.", sub-line "We record about 8 seconds of the call's sound and the server deletes it after the test." Off by default, locked while a check runs.
- `/check-person`: when it is ticked, or once a voice result exists, a "Voice" step card joins the step row. Label "Count from one to ten out loud", then the finding; caption "Voice · N% · Sample"; white top border while the counting is asked. At 1440 px the Likelihood card wraps to a second row.
- `/check-person`: the checker's own camera appears in the video box's bottom-right corner: 25% wide, mirrored, 12px radius, the box's existing border. While the voice test runs, "Asking them now" shows "Please count from one to ten out loud."
- `/m/person`, checker screen: the same tick-box card under the link card; when ticked, a "Voice" StepCard in its own row under the step row (label "Count from one to ten", caption "Voice · N% · Sample"); own camera as a corner view (25% wide, 10px inset, mirrored, 12px radius, border `rgba(255,255,255,.13)`).
- `/m/person#join=` (the other person): a new line in the "This call" card, always shown: "The person checking you may also send a few seconds of your voice to our server for a voice test. The server deletes it after the test."
- `/m/person#join=`: the checker's video is now the main picture once it arrives, and the person's own camera moves to the corner view. Until then their own camera fills the box as before.
- `/m/person#join=`: the instruction "Please count from one to ten out loud." can appear in the instruction slot. If the call room cannot be reached, the video box says "Could not reach the call room. Check the connection and try again." and the chip reads "Call ended".

### Phone home screen (23 December, 5:40 am)

- `/m`: the three status pills on the cards ("Photo ready", "Not built", "Works") are replaced by the chevron arrow from the "Latest check" card (20px, the `ico` class). Aneesh asked for it: "Not built" on "A person" was no longer true, since the live call is built.

### Full screen on a phone (23 December, 5:50 am)

Aneesh asked for the phone app to use the whole screen with no browser bars.

- Installed app: the manifest now says `display: "fullscreen"` (falling back to standalone), portrait, with PNG icons made from your logo (`web/public/icons/`: 192, 512 and a maskable 512). Android needs PNG icons to install it as a real app.
- In a normal browser tab on a phone: the first tap on any phone screen takes the page full screen, so the address bar, tabs and navigation buttons hide. Swiping down leaves it. Desktop windows are not touched (`web/src/lib/fullScreen.tsx`).
- The phone shell's width cap went from 390px to 480px, and the bottom bar's from 358px to 448px, so a wider phone is used edge to edge.
- The phone shell now fills the real screen height (`100dvh`) and pads itself for the notch and the gesture bar (safe-area insets); the bottom bar sits 16px above the gesture bar.

### File name removed from the check window (23 December, 6:30 am)

- `/check-file`: the loading window, the "Report generated" popup and the "Could not check this file" window no longer show the file's name. Aneesh asked for it: a name next to an answer could look as if the name decided it. (It never does: the same clip scores the same under any name, and the server only ever sees the name "media".)

### Origin label check (23 December, 6:45 am)

Aneesh asked for it, and decided that a verified label saying "made with AI" gives "Likely manipulated" on its own.

- Check a file, photo and video: a new step "Origin check" on the progress line, in the report, the step list and the PDF. No new markup: it uses the existing step rows. Photos show it as step 2, videos as step 1.
- Its findings, for example: "This file carries no origin label. Most files do not." and "The file's own label, signed by Google LLC, says it was made with AI."
- New report reason: "This file carries a signed label from its maker saying it was made with AI."
- Video with consent: the progress line now says "Checking the video." first, and "Sending the video to our server…" only when a server test really starts. A video decided by its label never shows "Sending".
- Check a file: a new progress line, "Loading the label reader. The first time takes a while.", shown only for a file that carries an origin label, the first time (the reader is a 9 MB download).

### Menu entries for "Check what was said", and dark scrollbars (23 December, 7 am)

Aneesh asked for both.

- Website sidebar: a new entry "Check what was said" under "Check a caller", with a speech-bubble icon drawn in the same line style as the others. `/check-said` now highlights this entry instead of "Check a file".
- Phone home (`/m`): a fourth card, "What was said" with the line "Words in a video or voice note, checked on the web", the same icon and the arrow. It opens `/m/said`.
- Scrollbars everywhere are thin with a faint thumb (`rgba(255,255,255,.16)`): black track for the page, no track for the side menu, drawers and tables. The page background behind everything is black, so pulling past the end of a page on a phone shows no white edge.

### A phone opening a website address gets the phone screen (23 December, 8:20 am)

- On a phone (touch screen, up to 820px wide) these addresses now open the matching phone screen before anything is drawn: `/` → `/m`, `/check-file` → `/m/file`, `/check-person` → `/m/person`, `/check-caller` → `/m/caller`, `/check-said` → `/m/said`, `/reports` → `/m/report`, `/settings` → `/m/more`. Pages with no phone version (Models, Help, Checks, Profile) and the shared `/caller` page stay as they are. With "Request desktop site" on, the phone keeps the website. Laptops are not affected.
