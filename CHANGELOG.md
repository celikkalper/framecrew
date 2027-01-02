# Changelog

All notable changes are listed here. The project follows [Semantic Versioning](https://semver.org).

## Unreleased

- **Charts in step with the voice:** tables, charts and numbers now come on the screen when the narrator says them. Drawn clips are made after the voice and take their times from it, a template can wait for a word (`say`), and every draft is measured: what comes more than half a second early or 0.8 seconds late is named with its time. The quality checker sends such a draft back. `npm run speech -- "<video folder>"` shows the table of said and seen times. Videos made before have no named words for their drawn clips; the report says so.

## 1.57.1

- **Set up with a right click:** the menu of a channel offers the places it does not have yet ("Set up Instagram", "Set up TikTok", "Connect YouTube"), and the menu of "No channel selected" a new channel or profile. The channels in the list now have this menu too. FrameCrew Desktop 0.8.10 opens the chat with the command in its box; you send it yourself.

## 1.57.0

- **No channel selected:** the channel list begins with an entry for no channel, and the office opens with it. A chat begun in FrameCrew Desktop then belongs to no channel, for example to set up a new profile. Channels in which something goes on stay in sight beside it, and a new channel's job still opens its channel once that exists.

## 1.56.0

- **Your own photograph on the cover:** put pictures of yourself into `photos/me/` or of a product into `photos/products/<name>/` in the channel folder, and the cover designer uses them for thumbnails and covers. Light and background are made to fit; face, product and label stay as they are, and the quality checker compares them. Without such a file there is still no real face or product on a cover. The approval card says when a photograph goes to the image provider.

## 1.55.0

- **Narration check:** the office listens to every recording on your computer and compares it with the script: words left out, a sentence said twice, a cut ending, a silent recording or the text of another scene. You only see the doubtful scenes, and nothing is recorded again without your approval. It is free and nothing is uploaded; it asks once before downloading the speech recogniser (583 MB, once, for all languages). Tone, stress and a stutter inside a sentence still need your ear. Windows only for now.
- **3D scenes outdoors:** the visual director can draw sea, sky, clouds, hills, rain, snow and lightning in day, sunset, night, storm, overcast or snowy light, with things that ride on the waves, motion blur and soft focus. Drawn on your computer, no credits (`npm run explainer -- model nature <project>`).
- **Explainer clips are really silent:** a clip no longer gets the engine's own music, and Python is no longer needed to make one.

## 1.54.0

- **Better stories in every script:** the parts follow from each other ("but", "so" instead of "and then"), a detail that is mentioned is used, and the video has one strongest moment and a last sentence that stays. When the topic offers it, the scriptwriter also takes at most two of five means: danger known early, the viewer adds it up, one person for the many, in the room, the lowest point. Nothing is invented for it, and the fact checker looks for that before you see the script.

## 1.53.0

- **Four new rules for pictures:**
  - One wrong detail is corrected ("change only this, everything else stays") instead of making the whole picture again. FrameCrewFlow can now take a finished picture as the one to correct.
  - A scene with several things is described in layers: background, foreground, then the main thing.
  - Every prompt says what the picture is for.
  - Made pictures never pass for real documents: no genuine-looking old newspapers, letters or archive photographs. The quality checker looks for them, and the rule holds for covers and posts too.

## 1.52.0

- **Delete ideas whose day has passed:** an idea in the calendar that nothing was made for can be deleted once its day is over. Open it, press "Delete idea" and confirm. Its line in `plan.md` and a folder that was begun for it stay, and the planner does not bring it back by itself.

## 1.51.0

- **Choose the opening:** every script comes with three openings of different kinds (question, bold claim, striking number...), each with a sentence on why it could work. You pick one on the script card and the office puts it into the script.
- **Openings that hold viewers:** `npm run openings` and "Video results" compare the kinds of opening in a channel's own numbers: who was still watching at second 30 (YouTube) or second 5 (Shorts), the average watch time on Instagram, views on TikTok. It says "not enough data" until two kinds have three videos each that are a week old with 100 views, and the scriptwriter prefers a kind that leads.

## 1.50.0

- **TikTok drafts:** after your approval the office sends a finished vertical video to your TikTok inbox as a draft, 10 minutes before its time or at once. You open it in the TikTok app, paste the caption and post it; the office never posts there. The caption comes to your phone and stands in the calendar with a copy button, and the calendar notes by itself when you have posted it. It needs the product "Content Posting API" and the scope `video.upload` in your TikTok app, and connecting once more ([docs/tiktok-setup.md](docs/tiktok-setup.md)). It has been tried against a stand-in only, not with a real TikTok account, and TikTok does not say whether it works in its Sandbox. Photo posts stay by hand.

## 1.49.0

- **YouTube and social media apart:** a channel that has both gets two clear tabs, "YouTube" and "Social media" (Instagram and TikTok inside it). Each shows only its own jobs, media, commands and teams, and blinks when something there waits for you. A channel with only one place has no tabs.
- **Offices without YouTube:** a new office asks once what you will do: YouTube, social media or both. With social media alone the screen has nothing about YouTube: no commands, teams, calendar button or statistics, and it says "profile" instead of "channel". You can change the answer at any time; existing offices are not asked and keep their channels.

## 1.48.2

- **Calendar and Statistics close with their own button:** a second click goes back to what was open before, with its side (YouTube, Instagram, TikTok) and job.

## 1.48.1

- **Public videos are seen without a sign-in:** on a computer where a channel is not connected to YouTube, the calendar went on showing a video as "not checked" after it had gone public. The office now looks at the channel's public YouTube page; private and scheduled videos still need the connection. The same happens when a connection has run out.
- **Every video can be marked as public by hand,** also one the office uploaded, with or without a YouTube connection. A newer answer from YouTube replaces the mark.

## 1.48.0

- **The card of a draft asks for the render speed after the size:** calm (at most half of the processor, the computer stays usable), fast (almost the whole processor) or fast with the graphics card. What comes closest to the office's own render settings is chosen beforehand. The agents ask the same when you decide in the chat.
- **Fixed:** a render encoded by the graphics card had no quality set; it now gets enough data for its size (16, 28 or 60 Mbit/s).

## 1.47.1

- **The calendar shows all of the channel's YouTube videos that have a date,** also those uploaded without the office and those whose folder was removed. Such a day no longer counts as free.
- **One video, one entry:** a video folder whose name differs from the title is recognised by its `publish.md` or `script.md`, instead of standing in the calendar a second time as "in production".
- **On another computer** the calendar says which channels have to be connected to YouTube again; the sign-in does not travel with the channel folder.
- **Fixed:** an empty answer from YouTube marked all videos of a channel as "not found". What was known now stays, and videos marked that way before are shown correctly again.
- **Fixed:** Shorts that had moved into the folder of their long video could come back from the Obsidian vault as extra ideas.

## 1.47.0

- **Research for Instagram and TikTok:** a new agent, the social media researcher, looks at the niche and its audience, similar accounts and current trends, and proposes post ideas with evidence. `Instagram niche research` and `TikTok niche research` do all of it, `Instagram trends` and `TikTok trends` are the quick look. Setting up a profile offers it first. It reads public pages only, never signs in, and leaves YouTube's agents and files alone.
- **YouTube, Instagram and TikTok are logos** beside the open channel, without their names; the name shows when you point at one.

## 1.46.0

- **Statistics of TikTok:** the Statistics tab has a TikTok side. For a connected account it shows followers, views, likes, comments and shares for 7, 28 and 90 days, and every public video, also those posted without the office. TikTok tells only totals, so the office writes them down and works out the days itself; the first day shows totals only. It needs the user's own TikTok app and runs in its Sandbox (`docs/tiktok-setup.md`). The office only reads; posting to TikTok stays by hand.
- **TikTok is made like Instagram:** `Set up TikTok`, `New TikTok post: <topic>` and `TikTok from video` use the same social media agents. A channel gets a TikTok profile, themes, a plan and publish days of its own; photo posts are drawn 1080 x 1920, clear of TikTok's buttons, and checked against TikTok's limits. The channel has a TikTok side beside YouTube and Instagram. The Instagram strategist is now called social media strategist.
- **Fixed:** an idea for Instagram that was planned without a time stood in the calendar at the time of the long videos, although Instagram had a time of its own.

## 1.45.0

- **A channel folder holds everything about the channel:** its jobs with their approvals, statistics, restore points and Flow projects now lie in `workspace/channels/<channel>/.office` instead of `workspace/.office` and `workspace/.versions`. To go on with a channel on another computer, copy that one folder; an open office shows its jobs within a few minutes. What older versions kept elsewhere is moved the first time the office opens. YouTube and Instagram sign-ins are not in the folder.
- **More in Obsidian:** every channel gets `Statistics.md` with its numbers and `Work.md` with your decisions and the agents' reports, and the statistics are backed up there too.
- A removed channel takes its jobs along and brings them back.

## 1.44.0

- **Week and day in the calendar:** besides month and list. The number of a day opens that day; phones have week, day and list.
- **Master prompt is an icon** in the top row, with a green dot while one is chosen.
- Lists that drop down have the colours of the theme.

## 1.43.0

- **ai33 is part of the office:** voices from ai33.pro need no plugin any more. The tool is called `FrameCrewAi33`, comes and is updated with the office, and works in Claude Code, Antigravity, Gemini CLI and Codex. A key that was saved for the ai33 plugin goes on working; the plugin itself can be turned off.
- **Recordings go straight into the video:** into its `audio` folder, without a detour through `ai33-out`.
- **No recording is paid for twice:** when the program closes in the middle of a recording, repeating the request fetches it without new credits. A broken connection does not start a new one either.
- **Change the ai33 key:** `npm run ai33 -- key`, or Settings in FrameCrew Desktop, opens a page on your computer. The key is checked, saved there and never shown or written in the chat.
- **Updates are found again:** the office asked GitHub at an address that answers only 60 times an hour for a whole internet connection. It now uses one without that limit.

## 1.42.0

- **One place for all channels:** the row of channel tabs is now one button with the open channel. It opens a list with a search field, the channels that wait for you or are at work first. Beside it "Right now" shows only those that need you or work, so the bar stays the same with five channels or fifty. The channel buttons of the calendar and the statistics keep to one line, too.
- **Remove a channel:** in the list, ⋯ and "Remove channel" take a channel off the office, the calendar and the statistics. Its files wait in `workspace/removed-channels`; "Removed" puts it back or, after asking again, deletes it for good. A channel with a running job is not removed, and the notes in Obsidian stay and don't bring it back.
- **YouTube and Instagram side by side:** a channel has a tab for each place it publishes to, with its own jobs and media. The Instagram tab shows the account, what goes out next, what is being made and what is out. "Add an account" tells how to connect a missing one.
- **Right click on a channel** in the top row: open it, open a chat (in FrameCrew Desktop), go to its YouTube or Instagram side, close it or remove it. A closed one only leaves the row; it comes back when it waits for you or starts a new job.
- **Logos of the platforms:** the list of channels shows where each one publishes: YouTube and Instagram open their tab with a click, and fifteen more, from TikTok and Facebook to LinkedIn and Twitch, are shown when `profile.md` names them under "Platforms".
- **Statistics of Instagram:** the Statistics tab has a YouTube and an Instagram side. For a connected account it shows followers, views, people reached, interactions and profile visits for 7, 28 and 90 days, and how posts, Reels (with the average time watched) and stories did, also those posted without the office. The office only reads the numbers and keeps them on this computer; Meta deletes those of a story after a day, so it looks every hour while it is open. The connection needs `instagram_manage_insights`, which the setup already asked for.
- **Channel names:** a note in brackets that was cut off in `profile.md` is no longer shown as part of the name.

## 1.41.1

- **Agent mode stays on after a change of model:** when Nano Banana 3 has reached its limit and the work goes on with 2.1, Flow makes the pictures together in Agent mode as before. Until now the model could not be chosen there, so the agents went over to making them one by one.

## 1.41.0

- **Palettes and fonts:** the office screen has nine palettes, each for day and night, and a choice of fifteen fonts, Montserrat among them, behind the new Appearance button.
- **Ready themes:** eighteen themes from [tweakcn](https://tweakcn.com), each with its own font, corners and shadow; the font can still be changed after choosing one. Where a theme's text would be hard to read it is made a little darker or lighter.
- **One choice for both:** the 3D office takes the colours too. In FrameCrew Desktop the choice is made once, in its settings, and counts for the app and the office together.

## 1.40.0

- **The size is chosen when the draft is approved:** the card with the draft offers 1080p, 2K and 4K for the final render, all at 30 frames a second. The draft is 720p.
- **No final render without that approval:** the render itself refuses to start, and a new draft has to be approved anew.
- **The draft goes by itself:** once the final render is done and has no fault, `video-draft.mp4` is deleted. Until now it stayed until the video was public.
- **Single lost frames are found (black, or a wrong picture for a moment):** the measurement after a render looks at every frame. Before it looked at 12 a second and only counted black of half a second or more.
- **A ready-made transition ends when it is over:** the picture after it was drawn through the graphics layer for the rest of the shot. That made renders slower and is where black single frames were seen.

## 1.39.1

- **Music window opens once:** searching and fetching tracks and effects no longer opens and closes Chrome every time. The window opens minimised, stays in the background until the video has all its music and effects, and then closes. It comes to the front only when you have to sign in.
- **Flow finishes one channel, then the next:** when two channels make pictures at the same time, the one that began first makes all of its pictures and clips before the other begins. Before, Flow went back and forth between them.
- **The visuals counter shows what Flow has made:** the card says how many files have come from Flow while they are not in the video yet, instead of only "0/67". The visual director now puts each accepted file in place at once.
- **A slow Flow page no longer stops a batch** with "did not switch the aspect ratio to 1:1 (it shows 1:1)".

## 1.39.0

- **A chat from the channel's tab:** in FrameCrew Desktop each channel tab has a small button that opens a chat for that channel.

## 1.38.0

- **No subject twice:** the office keeps a list of everything a connected channel has published, also from before the office: title, date, what the video is about (from its description) and its chapters (`published.md` in the channel folder, and in the Obsidian vault). The planner and the trend analyst read it before they propose an idea, and `npm run topics` shows the videos nearest to an idea.
- **Smaller channel tabs:** one line each, so more channels fit. The frame of a channel blinks while something in it waits for your decision.
- **Calendar and Statistics** are in the top row beside the other buttons.

## 1.37.0

- **Transitions chosen by the editor:** the editor agent now looks at every change of picture side by side, with the words spoken there, and decides what fits: a cut where the subject goes on, a move of the camera to another place, a dissolve for "later", the channel's signature for a new chapter. The quality checker looks at the result. Before, the render picked at random or used one transition for every change.
- **520 ready-made transitions:** 501 of gl-transitions and 19 of Remotion, free and rendered on your computer. `npm run transitions` shows, searches and checks them.
- **Both pictures move:** in these transitions the picture that leaves takes part as well, instead of being covered while it stands still.
- **Remotion Bits as a fourth template pack:** `npm run packs -- add bits` (text, counters, typewriter, gradients).
- The editor agent now runs on Sonnet by default, because it has to judge pictures. Your own choice under "Agent settings" stays.

## 1.36.5

- **Which chat works on which channel:** the office now tells FrameCrew Desktop, so each chat tab there carries the name of its channel.

## 1.36.4

- **Media cards name every fact:** video name, video length, date made and time made, each on its own line; sounds likewise, pictures without a length. Before, only the time of day stood there and was easily taken for the length. Draft, finished and so on is now a small label.

## 1.36.3

- **Antigravity, first message of a chat:** the office tools appear there only from the second message on. The agent now says so and asks you to write "continue" after about 20 seconds, instead of suggesting a new chat, which did not help.

## 1.36.2

- **Same character, same object, same place** is now a general rule for every channel: whoever or whatever is seen in more than one shot looks the same in all of them. The visual director lists what comes back before the first picture, fixes each look once, uses reference pictures and makes a picture that differs again.
- **Objects and places** have rules of their own in `setup/guides/characters.md`: size, material, parts, and their state in the order of the story (whole, cut, cooked).
- **The quality checker** compares objects and places too and says FIX when one differs.

## 1.36.1

- **Pictures from Flow are made in Agent mode**, all pictures of a step together instead of one by one. This is now a general rule for every channel and also covers thumbnails and the channel identity. Returning characters and objects go along as references. One by one only when Agent mode has failed twice for a picture. Clips are made as before.

## 1.36.0

- **FrameCrewFlow:** the Google Flow tool is now part of the office. When Flow is chosen for images or clips, the update installs and connects it; open a new chat afterwards. The first time, sign in to Google in the Chrome window it opens.
- **Several chats at once:** every video has its own Flow project, so chats that work at the same time no longer mix up their pictures and clips. They take turns in one Flow window.
- **The window closes** when all chats are done with Flow, or after 10 minutes without use. The sign-in is kept.
- **Fixes:** ZIP downloads work on Windows without extra programs, downloading a collection never makes an empty one, and a window nobody has signed in to is recognised.
- **A Flow tool you installed yourself** stays as it is. The office uses only FrameCrewFlow, which has its own folder, ports and Chrome window. An AI tool may ask for permission the first time.
- Based on [flow-mcp](https://github.com/GTAI-1/flow-mcp) by GTAI-1 (ISC). Tried with Antigravity; Claude Code, Gemini CLI and Codex are connected the same way but not tried yet.

## 1.35.0

- **Music window:** the sound designer searches the YouTube Audio Library and downloads tracks and effects itself, in a Chrome window of its own. The first time run `npm run music -- open` and sign in to YouTube there; the sign-in is kept on this computer. The window is only used to search and download, never to upload or change anything. YouTube's terms restrict automated access, so an account without your channels is the safer choice.
- **One music library for all channels:** tracks and effects are kept in `workspace/library/` with the videos that used them. The agent looks there first and does not download the same track twice. `npm run music -- keep "<video folder>"` adds Audio Library music a video already has.
- **Credits:** a track that needs credit is marked, and its credit line is saved with it.
- **No made-up music:** agents no longer synthesize music with code.

## 1.34.4

- **Captions are no longer burned into the picture**, in long videos and in Shorts. They are still written beside the video as `output/captions.srt` and uploaded to YouTube with it. To have them in the picture, ask for it for a video or a whole channel, or write `"burnCaptions": true` in `scenes.json` or the channel's `look.json`.

## 1.34.3

- **Two chats of the same tool side by side:** the agents of a second chat no longer appear under the job of the first. They are shown in the job of the channel their brief names; when nothing tells the chats apart they are not shown rather than shown in the wrong place.

## 1.34.2

- **An agent is shown in the right channel:** when a chat had not opened its job on the screen yet, its agent appeared under the last finished job, even one of another channel, and the screen changed to that channel. Now a finished job only gets an agent whose brief names its channel.
- **The channel is never guessed:** a command can name it, e.g. "New video (channel: Bread Lab)"; FrameCrew Desktop 0.7.2 adds the open channel by itself. Without a name the chat asks when there is more than one channel.
- **No work without the office:** a chat that does not see the office tools looks for them again and otherwise tells you, instead of starting work the screen does not show.

## 1.34.1

- **An update no longer gets stuck on changed files:** if you (or an agent) changed the same lines as the new version, your changes are saved in `workspace/backup/<old version>/`, the new version is installed, and the update names the files and what to write in the chat to add them again. Changes that fit the new version stay in place as before.
- An office from 1.34.0 or earlier still has the old update script. FrameCrew Desktop 0.7.1 brings the new one first; without it, run `git fetch` and `git checkout origin/main -- scripts/update.mjs` once, then `npm run update`.

## 1.34.0

- **No more "continue":** in Claude Code and Antigravity a question stays open until you decide on the office screen, and the chat goes on by itself. Only if the chat was closed or stopped meanwhile do you still write "continue" there. In Antigravity this counts from the first new chat after the update.
- **Media:** the pictures, sounds and videos of a job show up on the office screen while they are made. A picture or video opens large, a sound plays in place. Without a job the newest files of the channel are shown. An upright video on an approval card no longer grows past the screen.
- **Automatic approval (off at first):** the idea and the script of a new video can pass without a card. Production, anything that spends credits, the finished video and every upload are still asked. It is turned on in FrameCrew Desktop under Settings, or with `"autoApprove": true` in `workspace/office.config.json`.
- **Style kit:** a channel writes its look down once in `look.json` (fonts, colours, transition, motion, captions, intro, music level) and every video is built in it. Without the file videos look as before.
- **New transition `page-turn`**, only used where it is named.
- **Writing on the scenes:** `overlays` in `scenes.json` with stickers, a chalkboard, a counter and a source strip. Text that does not fit stops the render instead of being cut; too little reading time and pieces on each other are reported, and `output/check/overlays-*.png` shows each of them.
- **Timed by the spoken word:** `say` for overlays, board lines, shots and closer framings, from the `.srt` beside the recording.
- **`reframe`** cuts to a closer framing of the same picture, **`hold`** lets the last picture of a clip stand for up to 4 seconds.
- **Channel intro** after the scene named in `introAfter`.
- **Several pieces of music** in one video, and `underVoice`: the render measures voice and music and sets the level.
- **`captions.srt`** has the voice's own lines when the provider gave an `.srt`; the scene times are in `output/scene-times.json`.

## 1.33.0

- **A smaller 3D office on wide screens:** it takes two fifths of the width instead of about two thirds, with the job and the departments below it. The approval cards, the channel, the commands and the office feed have the wide side.

## 1.32.0

- **Likes and comments in the statistics:** both have a card with the change against the period before, a line day by day and a column in the table of the channels.

## 1.31.0

- **The finished video is named after its title:** once the title is there, `output/video.mp4` becomes `output/<title>.mp4`. There is only one file, so it takes no extra space, and a new render or a new title replaces it. Uploading, the calendar, Instagram and the approval cards find it by itself. Videos finished earlier are renamed too.
- **The calendar in Obsidian:** the vault now has `Calendar.md`, the calendar of all channels with dates, states and links to the scripts, and a copy of the files behind the calendar and the videos. A new or emptied office folder is filled again from them.
- **Rendering:** a video made only of pictures, without a voice, no longer stops at the check of its visuals. `npm run check` works by itself again.

## 1.30.2

- **Closing the office:** `npm run office:stop` closes only the office of its own folder. In a folder whose office had never been opened it could close the office of another folder at the usual address.

## 1.30.1

- **The agents' rules in Obsidian:** `rules/` in the vault now has a note for every agent. A box at the top shows the built-in rules, in the language of the office and renewed with every update; your own rules stand below it. What is changed inside the box becomes your own rule.

## 1.30.0

- **Narrow windows and phones:** the channels move sideways with the mouse wheel, by dragging and by finger, and an arrow shows on which side there are more. The channel buttons in the statistics do the same. The 3D office is smaller there, so more of the channel fits on the screen.
- **Your own rules in Obsidian:** with a vault, the rules you added are notes there too, `rules/general.md` for all agents and `rules/<agent>.md` for one, and can be changed on either side. Deleting a note does not delete the rule; emptying it does. When both sides changed, the office's text counts and the other one is kept beside it.
- **The vault can be chosen in FrameCrew Desktop** (0.5.1, Settings). If the vault already holds the notes of an office, it asks whether to go on with them or to use a folder of its own.

## 1.29.0

- **Things are easier to find by colour:** the buttons in the top row have a clear outline, by day and by night. Every card that names a channel is outlined in the colour of that channel: its tab, its summary, its entries in the calendar and its buttons in the statistics. In the calendar the icon and the time still show the state. Calendar and Statistics have a colour of their own.

## 1.28.0

- **Characters stay the same person.** When an invented person, animal or mascot is in more than one shot, the visual director fixes the look once, makes reference pictures, repeats the same description in every prompt and compares every result; the quality checker looks again. A character of the channel can come back in later videos. The reference pictures are in the estimate you approve.
- **Clearer pictures:** prompts describe what can be seen instead of a mood, name where the light comes from, and use one camera move per clip.
- **Vertical videos:** faces and the main thing stay above the captions, and a landscape picture goes into a Short only when its middle is enough.

## 1.27.0

- **Your own rules:** write rules that every agent follows, or rules for one agent. They win over the built-in rules, stay when you update and can be taken back at any time. Asking you before publishing or spending, keeping passwords out of files and copyright always stay. FrameCrew Desktop shows them under Settings → Rules, next to a summary of the built-in rules in English and Turkish; without it, an agent's own rules are in its "Agent settings". The notes you gave agents before are now their rules.
- **An update brings the new agent files by itself.** Writing "Update office" in the chat afterwards is no longer needed; start a new chat. An agent file you changed yourself stays as it is and is named.
- The version on the screen now says that it is the office's, because FrameCrew Desktop has a version of its own.
- When you update to this version, the old update program may still ask you to write "Update office". You can skip that.

## 1.26.1

- **Repetition is found before it costs credits:** the fact checker now compares the hook type, the structure and the wording with the last three videos before you approve the script. The quality checker at the end looks only at a repeated look. Writer and checker use the same measure.
- **Every agent reads the channel's rules and memory** (`rules.md`, `memory.md`) before it starts, and the scriptwriter also the lessons of earlier videos.
- **The voice is recorded after the visuals are finished**, so the two agents no longer overwrite each other's scene list. The production may take a little longer.
- The stats analyst uses vidIQ and NexLev only after you approved the credits.
- The sound designer notes the music of each video, the editor can use its editing skills, covers of vertical videos are vertical, and the fact checker has its own instructions for Instagram texts.
- Canva is recognised by its tools, also when its connection has another name on your computer.
- After the update write "Update office" / "Ofisi güncelle" in the chat of the office: this brings the new agent files into your office.

## 1.26.0

- **The name is now written FrameCrew**, on the screen, in the documents and on the website. Nothing moves: the repository, the address, your folders and the notes folder in Obsidian keep their names. The office screen, the documents and the page for the Instagram connection now carry the FrameCrew logo, the red film reel.
- **Statistics of one channel:** the channels stand at the top of the page. Choosing one brings its own page: its figures with how much of a video is watched on average, its daily line in its colour, its most viewed and its latest videos. A channel that is not connected yet says what to do.

## 1.25.0

- **New look for the whole office screen:** calmer cards in three steps of depth, one style for buttons, switches and tabs, by day and by night. The coral accent now appears only where something waits for you: approvals and an upload that is due.
- **The approval card stands on its own**, framed and marked "Waiting for you". On a computer its buttons stay in sight while you read a long script.
- **On the phone** there is a bar at the lower edge for Office, Calendar and Statistics, a waiting approval comes first, and the channel statistics are cards instead of a wide table.
- The simple view shows the state of every agent, the calendar outlines each entry in the colour of its state, and an agent is turned on and off with a switch.
- The demo no longer has the "Speed up" button: the real office has none, because the agents take the time they take.

## 1.24.0

- **Statistics tab:** next to the calendar, how the connected YouTube channels are doing, all together or one of them: subscribers, views, watch time, subscribers won and estimated revenue in the last 7, 28 or 90 days, the change against the period before, a line for every day, and the most viewed videos with how many times the channel's usual they reached. The office only reads from YouTube; it uses no AI quota and no credits.
- **Revenue** is YouTube's own estimate in US dollars, for channels in the Partner Program; other channels simply show none. It is read with a permission of its own and stays on your computer.
- **For watch time, revenue and earlier days** enable "YouTube Analytics API" in the Google Cloud project you already have and connect each channel once more ("Connect YouTube"). Without that, the tab shows subscribers, views and videos, and the office collects the daily numbers from now on. Existing connections keep working.
- `npm run youtube -- statistics` reads the same numbers in the chat, and the stats analyst uses them.

## 1.23.1

- The name of a department at the lower or upper edge of the 3D office ("Social media") is no longer cut off, also when the bar above the stages grows.
- Agents that work at the same time stand side by side in that bar on wide screens, so the office keeps its size.

## 1.23.0

- **The bar above the stages says what is happening right now:** the agent at work and its task, the stage the main chat is in, the render, or the card that waits for you. A finished render no longer stays there when the job has gone on.
- **Time left for every kind of work:** pictures, clips and recordings are counted as they arrive ("12/40 visuals, about 14 min left"). For other work the office uses how long the same agent or stage took before; without earlier runs it says so instead of guessing.

## 1.22.0

- **Every picture once:** a picture or clip that is used in two scenes, a clip that starts over and a clip that runs forward and then backwards are now found, with the scene and the second. The final render does not start until they are replaced (a draft still does). `npm run visuals -- "<video folder>"` checks it before any rendering, at no cost.
- **Several shots in one scene:** `shots` in `scenes.json` puts different pictures and clips under one long narration, so nothing has to be stretched. A clip that is slightly short plays a little slower; what is still missing is reported with the number of new shots needed.
- **End screen:** long videos end with 12 quiet seconds in the channel's colours, with room for the next video and the subscribe button. YouTube lets only you place those two in Studio; the upload checklist says where and from which second. `endScreen` in `scenes.json` changes the line and the length or turns it off.
- **Clips with hands and tools:** a new guide (`setup/guides/clip-prompts.md`) for prompts that say who holds what, where it touches and what happens then, with examples for axe, knife, flint and steel. The visual director starts from a checked still, looks at eight frames of every clip and replaces what is wrong; the quality checker treats a wrongly used tool as a reason to send the video back.
- The production estimate counts shots by the length of the narration and includes a reserve for clips that have to be made again.

## 1.21.3

- **Antigravity's current models:** the agent settings now say where Gemini Neon, Carbon, Helium and Hydrogen are chosen (in the chat's model selector; Antigravity's agent files take only the session's model, `flash` or `pro`) and which one we suggest for each agent.
- In Antigravity the light agents (voice, sound, edit, publish planning, comments) can now also be set to the session's model.

## 1.21.2

- **The office stays open when Antigravity opens it (Windows):** Antigravity ends everything a command started as soon as the command is done, so "The office is open" was followed by a closed office. On Windows the office is now started by Windows itself, apart from the program that asked for it; if that is not possible, it starts as before.

## 1.21.1

- **Restore points no longer fill the disk:** the office kept a copy of every rendered video at every stage and never cleaned up (tens of GB after a week). Rendered videos and files over 200 MB are not copied any more; going back leaves them where they are, and a new render costs no credits.
- One minute after the office opens, and once a day, it removes such copies made by older versions, points older than 30 days (the newest of every folder stays) and contents no point needs. Your finished videos in `workspace/channels/` are not touched.
- The half-size draft of a video (`output/video-draft.mp4`) is removed once the video is public and its final version is there.

## 1.21.0

- **The office posts to Instagram by itself:** Reels, carousels, single pictures and stories, through Meta's official interface and your own free Meta app. Say `Connect Instagram`; the setup is described step by step in `docs/instagram-setup.md`. Every channel has its own connection, and the access token is pasted on a page on your own computer, never in the chat.
- Every post needs your approval: "Post it for me at this time", "Post it now" or "I'll post it myself". If the text or a picture changes after your approval, it does not go out and the calendar says why.
- Meta's interface cannot schedule, so the open office posts when the time comes. If the computer was off, it still posts within three hours, later it only tells you. The phone says when a post is out or could not go out, if notifications are on.
- A post never goes out twice: after a lost connection the office first asks Instagram what became of it, and stops when that is unclear.
- Pictures: Instagram takes pictures only from a web address. `npm run instagram -- pictures on` (optional) shows exactly the pictures of a post at a random address while it is posted, through Cloudflare's free tunnel.
- The AI label, alternative texts and hashtags are sent along; a post without a decision about the AI label is not posted.
- Going back to an earlier restore point no longer forgets that a post is already out.

## 1.20.0

- **Instagram:** a new Social media department with three agents: the Instagram strategist (profile, themes, plan), the copywriter (slides, caption, hashtags, alternative text) and the post designer. Three commands: `Set up Instagram`, `Instagram from video` and `New post: <topic>`.
- **Posts drawn by the office:** `npm run post` turns a `post.json` into finished pictures: carousels, single pictures, stories and Reel covers, in the channel's palette, with four typefaces. The writing is real type, so it is never garbled and every language keeps its own characters; it makes itself smaller until it fits. No credits. It checks the post against Instagram's limits (slides, hashtags, caption, AI label) and can show how the newest posts look beside each other on the profile.
- Posts are in the calendar and in the phone reminders with their kind. Instagram can have a rhythm of its own (`npm run schedule -- config ... --platform instagram`), and `npm run schedule -- set` takes a fixed `--date` and `--time`. Posting is done by hand for now; the office gives the files, the text and the steps.
- A guide for the agents about what Instagram recommends, with its formats and limits: `setup/guides/instagram.md`.
- Instagram texts: at most 5 hashtags (Instagram's limit) and a reminder to switch on the AI label for realistic AI pictures, clips and voices.

## 1.19.0

- **Calendar, videos uploaded by hand:** a video you uploaded in YouTube Studio no longer stays an idea. For a connected channel the office reads the channel's 50 newest uploads and recognises planned ideas and finished videos by their title (capitals, signs and hashtags do not matter), with their real date, state and views.
- **Mark it yourself:** click a video in the calendar and choose "Uploaded, goes out at its time" or "Public", with a link if you like. A video marked for its time turns public in the calendar when the time comes. The mark can be removed, and YouTube's own answer always counts more. In the chat, or with `npm run schedule -- mark`, it works too.
- The open office asks YouTube by itself when it opens, every six hours and soon after a publish time, not only when phone notifications are on.
- A date in brackets after the channel name in `profile.md` is no longer shown as part of the name.

## 1.18.1

- **Phone notifications:** the code is no longer kept in the office's working file (`workspace/.office/phone.json`, never part of the repository), only in `~/.channel-office/`. The file cleans itself when the office opens.
- The setup window has a link that shows the sent messages on the computer, and says what to check when nothing arrives.
- **Setup in a folder with spaces in its name** (such as `Youtube Ofis`) failed on Windows while installing the Explainer Video packages. Fixed.

## 1.18.0

- **Notifications on your phone:** press "Turn on notifications" in the Calendar tab, install the free ntfy app and type the code (or scan it on Android). No account and no Google settings are needed. The phone reminds you 1 day and 1 hour before every publish time and says how the video stands ("ready, not uploaded"); Instagram and TikTok videos also ring at their time. The times can be changed.
- The phone also tells you when an approval card has waited three minutes. This can be turned off.
- Reminders are handed over up to three days ahead, so they come with the computer off too. Moving or removing a video moves or removes its reminders.
- With notifications on, the office asks YouTube for the current dates when it opens and every six hours, so dates changed in Studio reach the phone.

## 1.17.1

- **Title and thumbnail as one pair:** a new guide (`setup/guides/packaging.md`) for the cover designer. Both lead to one question, each does its own job, and each of the three options pairs them in another way. Every option passes a cover test before a picture is made. The SEO specialist keeps the approved pair together, and the quality checker tests it.

## 1.17.0

- **Calendar, colours by state:** public (green), scheduled (blue), private (grey), ready (amber), in production (purple) and idea (light grey) are told apart at a glance; unlisted videos have a state of their own. The channel is shown by its round badge or logo.
- **Calendar, channel buttons:** a chosen channel is filled with its colour and has a tick; one that is off is an empty dashed outline.
- **Calendar, long and short videos:** Shorts, Instagram and TikTok videos each carry a tag of their own colour, and each kind can be shown or hidden.
- **Video folders:** Shorts lie in the folder of the long video they were made from (`videos/<video>/shorts/`), with `instagram/` and `tiktok/` beside them; a Short of its own goes to `videos/shorts/`. `npm run videos -- tidy` moves Shorts made earlier, with their calendar entries, restore points and Obsidian notes (`--dry` only shows it). Folders that are not moved keep working. Going back in a long video leaves its Shorts as they are.
- `npm run videos -- share` puts a finished Short with the platform's own text into the Instagram and TikTok folders; `posted` marks it as posted in the calendar.
- A Short no longer takes a publish slot away from a long video.

## 1.16.2

- The AI tool at the top of the office screen is a label now, not a menu: the setup command of the tool decides it, so it can no longer be changed by accident.

## 1.16.1

- The website moved to a repository of its own, so it is no longer part of a download or clone of the office.
- The demo on the website shows three sample channels and their calendar.

## 1.16.0

- **Calendar, "Needs a look":** a video that goes out soon but is not uploaded comes first, in red. The rest is gathered per subject instead of repeating the same sentence for every channel.
- **Calendar months:** weeks without anything are drawn thin, so the full weeks are in sight; today has a frame and a label.
- **Channel colours:** a channel has the same colour in its tab and in the calendar. A channel with a logo keeps its logo, framed in that colour.
- **Top bar:** day/night and 3D/simple view are small icon buttons.
- **Agents:** only agents that work, wait or need attention show a state; "Idle" is no longer written next to everyone.
- **Simple view** now also shows all stages of the job, who works on what, and the latest results.

## 1.15.0

- **Smaller, calmer buttons** on the whole office screen: one small size everywhere, a little taller on phones so they stay easy to tap. Tabs, choices, menus and text boxes follow the same size.
- The office screen is now built with Tailwind CSS and shadcn/ui components. The colours, the 3D office and the way it works stay the same.
- The screen needs new packages: update with `npm run update` (after a plain `git pull`, run `npm run setup`).

## 1.14.0

- **Calendar of all channels:** a new tab before the channels. Month or list (a list on phones), a colour per channel, Shorts smaller and easy to hide. Every video shows its state: idea, in production, ready, scheduled, published. Click one for its thumbnail, date and links.
- **Free publish days** of each channel's weekly rhythm, and ideas that have a date but no video yet.
- **Needs a look:** videos without a date, publish days that are near while the video is not uploaded, two videos of one channel close together, videos that should be public but are not.
- **Refresh from YouTube:** reads the real date and state of uploaded videos, so changes made in Studio show too (`npm run youtube -- refresh`). It changes nothing on YouTube.
- "Fill the calendar" / "Takvimi doldur" in the chat brings the dates of the existing `plan.md` files into the calendar. New commands `npm run schedule -- plan` and `unplan`.

## 1.13.0

- **`npm run update`** (or double-click `update-office.cmd` on Windows): closes the office, applies the newest version, installs what is needed, refreshes the files of Gemini CLI, Antigravity or Codex, and opens the office again. Changes made in the folder are kept. If the new version changes the same lines, the folder stays as it was and the files are named. It does not start while a video renders.
- **"New version" on the office screen** when there is one, with how to update (`"updateCheck": false` turns the question to GitHub off).
- **Obsidian notes sync by themselves:** the open office does it every two minutes instead of only at the start and end of a job. A note somebody is still writing waits for the next round.
- A note deleted (or renamed) on one side no longer comes back from the other. A second conflict on the same note no longer overwrites the first saved copy, and the screen lists the copies left to compare.
- Coming from an older version: see "Updating" in the README; from now on one command is enough.

## 1.12.1

- **Time left counts down:** the render bar runs every second instead of standing still until the next percent. Setting the sound and measuring after 100% has its own line, and a render that was closed partway says so instead of waiting for ever.
- **Late approvals arrive:** a decision made on the screen while the chat no longer waits is kept and handed over with the chat's next office call. The card says when the chat is not waiting: decide, then write "continue" there.
- **Cards close by themselves** when the job goes on after an approval given in the chat (next stage, a new question, an agent or a render starts). Cards left open by an older version close when the office opens.
- **"The render failed" although the video was there:** the office kept a shown video open after the browser had let go of it, which can keep Windows from replacing the file. That is fixed, and a render now writes next to the old video and takes its place at the end, trying again while the file is in use. If it still fails, the screen says why, and the message goes away when the job moves on or a newer video is measured with `npm run check`.
- Bold text, code and line breaks in the approval card are shown as such.
- After updating: close the office, open it again, start new chats. In the Gemini CLI, Antigravity or Codex folder also run that tool's `setup:` command again.

## 1.12.0

- **Reading time:** `npm run explainer -- check` also measures whether writing in a drawn clip stays long enough to be read, and the render's check compares it with the real length of the scene (`[reading]` in the report).
- **Motion guide** (`setup/guides/motion.md`): energy, easing, which chart fits which numbers, and how to avoid the look of machine-made clips. The visual director reads it before drawing.
- **Ready Three.js models:** person, car, plane, robot and cat, in the video's own colours (`npm run explainer -- model`).

## 1.11.1

- The "Show sample" button is gone from the office screen: a sample video can be tried in the [live demo](https://framecrew.flagraph.com/demo/) on the website.
- New website in English and Turkish: [framecrew.flagraph.com](https://framecrew.flagraph.com) (its code is in `apps/site`).

## 1.11.0

**Two offices side by side, channels as tabs, several jobs at once, and a screen made for the phone first.**

- **Taken port:** if 5173/5174 are in use (another folder's office, an older version or any other program), the office opens on the next free address and keeps it for this folder (`workspace/.office/ports.json`). So a Claude folder and an Antigravity folder can both be open. Claude Code's hooks follow the address; open a new chat when the office says so.
- **Whose office is it:** the AI tool of the folder stands next to the name on the screen and in the browser tab's title. It is set by the setup, or chosen there; another tool working in the folder no longer changes it by itself. The model names in the agent settings follow it.
- **A tab per channel** of the folder, with its logo and what is going on (waiting for you, working, number of videos). A channel without a job shows its videos and their state. Work that has no channel yet has its own tab.
- **Several jobs at once.** Before, a second job wiped the first one's screen and its waiting approval. Now each has its own desks, feed, approvals, restore points and render bar, and the office tools take a `jobId`. Two jobs in one channel: the agents are told, so they re-read shared files before changing them; the same video twice stops and asks you.
- **Phone first:** one scrolling column with the channels always on top, the question for you before the scene, large buttons and a menu; from 960px wide the scene and the panel stand side by side.
- **Opening twice is safe:** two starts at the same moment no longer stop each other. `npm run office` shows the screen again if no browser has it open.
- **Renders take turns** within a folder. Two at once shared a temporary folder and could spoil each other; the second now waits and the screen says so.
- Closing the office while several jobs run asks first (`npm run office:stop -- --force` closes it anyway).
- After updating each folder: close its office, open it again, start new chats. In the Gemini CLI, Antigravity or Codex folder also run that tool's `setup:` command again.

## 1.10.1

- The office screen shows the running version next to the name; clicking it opens the release notes.

## 1.10.0

**Channel Office is now called Framecrew.** Only the name changed: your channels, settings, Obsidian notes and YouTube connections stay where they are (the folder `~/.channel-office/` keeps its name on purpose). The repository moved to `github.com/celikkalper/framecrew`; the old address leads there.

Ideas taken from [Vidbucks](https://github.com/eynalliomer/vidbucks) (MIT, see `THIRD_PARTY_NOTICES.md`), rewritten for this office. No Python and nothing else to install.

- **Measured quality check:** every render now measures itself and writes `output/check/`: black picture, stretches without change, flashes, silence, loudness, sound longer than the picture, format and resolution, repeated pictures, scenes cut on a timer, plus pictures of every scene and of the first 2.5 seconds. The quality checker reads the report and looks at the pictures; before, it only read files. By hand: `npm run check -- "<video folder>"`.
- **Even loudness:** the render brings the sound to -14 LUFS without touching the picture (`"render": { "loudness": -16 }` changes it, `false` turns it off).
- **Words check:** `npm run words -- "<video folder>"` runs before the fact check: places without a source, sentences copied from the channel's other videos, figures missing from `research.md`, worn-out phrases (Turkish and English), paragraphs and sentences that are too long, prompts that ask for writing in the picture.
- **Agents:** quality checker (pictures, priorities P0/P1/P2, strongest and weakest moment), fact checker, scriptwriter (writing for the ear), visual director (show the meaning, motion rules), editor, stats analyst (reading order, one change at a time) and trend analyst (outlier score against the channel's median).
- **82 more Explainer styles** (214 in all): neon tubes, ukiyo-e, thermal camera, stained glass, pixel RPG, blueprint, paper pop-up, x-ray, newsreel and more, in `setup/explainer/extra-styles.json`. They are guides (colours, fonts, signature, rules) that the visual director draws with the Explainer engine; `npm run explainer -- start <style> <project>` writes the first page. 20 styles that look like one of the engine's own 132 were left out.
- **Three.js for the agents:** the visual director draws its own 3D scenes, not only the ready styles, and the cover designer may draw a thumbnail in 3D. `npm run explainer -- start three <project>` writes a lit scene to begin with, `still` shows one frame, `setup/guides/threejs.md` has the rules.
- **Blender** (optional, off): `npm run blender -- check|start|still|build` renders a `scene.py` to a silent clip. Used only when the user asks for it.
- **Study a reference video:** `Study video: <link or file>` measures the edit of a video you like (cuts per minute, opening, shot lengths, colours, loudness, words per minute, pictures of the opening and the whole) with `npm run reference`. The download is deleted after measuring; only rhythm and structure are taken, and the words check fails a script that shares a sentence with it.
- **Palette from Color Hunt:** paste a [Color Hunt](https://colorhunt.co) link or colours (`Palette: <link>`), for the channel or one video. `npm run palette` gives every colour a job and makes sure writing can be read; pictures, drawn clips, thumbnails, logo and banner follow it.
- Notes from the user are split into numbered changes with what stays as it is.

## 1.9.0

- **Codex (ChatGPT) support, experimental and NOT TESTED:** `npm run setup:codex` sets the office up for OpenAI's Codex (ChatGPT desktop app, CLI, IDE) next to Claude Code, Gemini CLI and Antigravity. It writes `AGENTS.md` (follow CLAUDE.md; spawn the named agent explicitly, because Codex starts subagents only when asked), the 16 agents as `.codex/agents/*.toml`, and `.codex/config.toml` with the `office` MCP server and hooks (`SessionStart`, `SubagentStart`, `SubagentStop`) that show agents on the office screen. Your own settings in those files are kept. Nothing here has been run in Codex yet; please report errors.
- Agent settings on the office screen list "fast / strong" for Codex. The model names behind them come from `codexModels` in `workspace/office.config.json` (default `gpt-5.4-mini` and `gpt-5.5`, examples from OpenAI's documentation); the choice is written into the agent's `.toml` file.
- `scripts/hook-forward.mjs --platform codex` tells the office which tool sent a hook; `platform` can now be `codex`.

## 1.8.1

- The agent settings on the office screen show the model names of the tool the office runs in: Haiku / Sonnet / Opus in Claude Code, Gemini Flash / Gemini Pro / the session's model in Gemini CLI, and fast tier / strong tier / the session's model in Antigravity (its subagents take tiers, not model names such as Neon or Carbon). The tool is saved as `platform` in `workspace/office.config.json` (written by `npm run setup:gemini` / `setup:antigravity` and kept current by the hooks).
- In Gemini CLI and Antigravity the chosen model is written into the agent's file, and the setup commands keep it when they are run again. Each tool remembers its own choice.

## 1.8.0

- **Render progress:** the office screen shows a percentage bar and the time left while a video renders (`render.mjs` reports to the office server; the estimate appears after the first few percent and is smoothed). The draft render and the final render both show it; a failed render is shown too. Nothing changes when the office is closed.
- **Canva** is a new `images` provider (`canva`): scene pictures and thumbnails with Canva's `generate-image`, editable thumbnails and title cards through `create-design` and `export-design`. Connect it in Claude's Connectors.
- **Explainer Video styles:** `npm run explainer -- add|update|list|info|sample|check|build|skill` brings in the 132 code-drawn 3D and animation styles of doorlessai/explainer-video (MIT) as silent clips a scene can use as its picture, at no credits. The visual director writes a small project per video, checks it and builds the clip.

## 1.7.0

- **Gemini CLI and Antigravity:** `npm run setup:gemini` and `npm run setup:antigravity` set the office up for Google's agent tools next to Claude Code: a shared `GEMINI.md` (follow CLAUDE.md, with the differences), the 16 agents converted to each tool's format (tools mapped, Antigravity light agents on the flash tier), the `office` MCP server, and command hooks. Existing settings, MCP servers and your own `GEMINI.md` text are kept; running it again updates in place.
- The office server understands Gemini CLI hooks (a subagent is a tool with its name) and Antigravity hooks (`invoke_subagent`), through `scripts/hook-forward.mjs`.
- New MCP tool `office_agent_status`: the main agent can show an agent starting or finishing (used in Antigravity, where subagents run in the background).

## 1.6.1

- Renders no longer take the whole processor: by default they use half of the cores at low priority (Chrome and ffmpeg included), so the computer stays usable. `"render": { "cores", "priority", "gpu" }` in `office.config.json` (asked in "Office settings") or `--fast` changes it.
- `--gpu` / `"gpu": true` now lets the graphics card both draw the frames (ANGLE) and encode the video. If the card fails on that computer, the render finishes with the processor and the card is not tried again (delete `apps/render/.cache/gpu-failed` to retry).

## 1.6.0

- **Faster renders:** the Remotion edit template is built once and reused until the code changes; most of the computer's cores are used; `--draft` renders at half size with fast encoding (`output/video-draft.mp4`) for the quality loop, and the full-size render runs once after the check passes. `--gpu` lets the graphics card encode (opt-in, because on some computers the encoder only fails at the end).
- **Timings:** when a job finishes, the office reports how long each stage and agent took (approval waiting counted apart) and keeps it in `timings.json` in the job folder.
- **Short vertical videos:** "New short" / "Yeni kısa video" and "Shorts from video" / "Videodan kısalar". Vertical videos get big word-by-word captions; the scriptwriter writes 20-60 second scripts; the SEO agent writes separate text for YouTube Shorts, Instagram and TikTok. YouTube Shorts upload with the existing connection; Instagram and TikTok are posted by the user, or through vidIQ's social tools if connected (with approval).
- **Channel memory and Obsidian:** each channel has a `memory.md` ("To remember") that is read at the start of every job and gets a dated line whenever the owner decides something for the channel. Optional Obsidian vault: `npm run notes -- sync` keeps the channels' notes in the vault both ways (Markdown only, never deletes, keeps both versions on a conflict) and writes a `Videos.md` overview per channel.

## 1.5.2

- Quota-saving default models: voice artist, sound designer, editor, publish planner and comment assistant run on Haiku; research, writing, design and checking agents on Sonnet. The office screen's model list now shows "Default (Haiku/Sonnet)" for each agent, and the setting can still be changed there.
- A Haiku agent that fails twice is run once more on Sonnet. CLAUDE.md recommends Sonnet for the main chat.

## 1.5.1

- Fixed: a full-screen template (`replace`) no longer ends in a black screen or vanishes in one frame. The picture stays underneath, the template runs for its own length (RenderComp states it) or the seconds you set, and fades out to the picture; the transition overlap is covered too.
- Fixed: 176 Remocn components that are stored as a single file broke `npm run packs -- use` for everyone after them. They are enabled correctly now, the right export is picked (not a duration constant), and an entry that cannot be built is skipped with a warning instead of blocking the others.
- Remocn transition effects (31 of them, such as swirl-dissolve) are not scene components; they are left out of the index and refused with a clear message.

## 1.5.0

- Automatic publish times: `npm run schedule` keeps each channel's weekly rhythm (`schedule.json`), the publish planner writes the next free slot as `publishAt`, no two videos share a slot, and the upload shows the time on the approval card. A publish time in the past is refused.
- New "Channel plan" / "Kanal planı" command: shows the calendar of all videos and fills the next slots with ideas that differ from their neighbours.
- `docs/youtube-setup.md`: step-by-step Google Cloud and YouTube connection guide in Turkish and English, with a problem table.

## 1.4.0

- Approvals given in the Claude chat now close the approval card on the office screen (`office_resolve_approval`); nothing keeps waiting in the browser.
- Fewer permission prompts: the settings that "Update office" merges allow all office commands, file work in the project, the connected providers and the browsers at once. Approvals for credits, uploads and publishing still happen in the office, and the agents still cannot read `~/.channel-office/`.
- Every video is its own: the scriptwriter writes a `treatment.md` (hook type, structure, pacing, angle) that must differ from the last 3 videos, the channel keeps a `variety.md`, and the quality checker says FIX on repetition.
- The render gives every video its own look (scene motion, 8 transitions, 5 caption styles, 6 colour grades), chosen from the video folder name unless `scenes.json` names them; `output/treatment.json` records what was used.
- Template packs: `npm run packs` adds RenderComp Free (50), React Video Editor Templates (81) and Remocn (700+) title cards, counters, charts and lower thirds (all MIT); a scene uses one with a `template` key. Optional remotion-superpowers plugin documented.

## 1.3.0

- One YouTube connection per channel: `npm run youtube -- connect "<channel folder>"` ties that folder to its own Google account, so channels on different accounts work side by side and connecting a new one no longer replaces the old one. `status` lists them, `status "<channel folder>"` checks one live.
- Upload, `brand` and `videos` use the connection of the channel folder they are given and stop if the account does not have that channel any more; the upload approval shows the channel name and `upload.json` records it. The channel folder gets a `youtube.json` (channel id and title, no secrets).
- An older single connection can be moved to a channel with `connect "<channel folder>" --use-current`.

## 1.2.1

- Banner: `npm run banner` builds the banner once, at TV size (2560 x 1440), with the logo, channel name and tagline always inside the central 1546 x 423 area that phones show. It also writes `brand/previews/` (TV, desktop, tablet, mobile). The image provider only makes the text-free background. `youtube brand` refuses a banner that is not 2560 x 1440.

## 1.2.0

- Agent settings: open any agent on the office screen to switch it off, choose its model (Haiku, Sonnet, Opus) or give it standing notes. Claude reads them at the start of every job (`office_agent_settings`) and applies them when it briefs the agent.
- Channel identity: new "Channel identity" and "Identity approval" stages in the new-channel flow. The cover and brand designer now makes a logo, a banner, a watermark and the channel description under `brand/`. `npm run youtube -- brand` puts the banner, description, keywords and watermark on the channel (the profile picture has no API; Studio steps are shown).
- Upload guard: `npm run youtube -- upload` refuses until the identity has been applied (`--skip-brand` overrides).
- Ctrl+C during an upload no longer leaves the publish planner "working".

## 1.1.1

- Fixed: while a video was uploading to YouTube, every worker on the office screen showed as idle. The upload now shows the publish planner as working, with the upload percentage, and finishes or reports the error on screen.

## 1.1.0 — 2026-12-18

- Agents keep working (and animating) after a failed tool call such as a page that won't open; only a real stop marks them as failed.
- Master prompt button on the office screen, in live mode too: add .md, .txt or .docx prompts, pick one; Claude uses the selected file.
- Wider, responsive side panel.
- Music and sound effects: new sound designer agent; YouTube Audio Library through the browser, your own library or ElevenLabs; music fades and per-scene effects in the edit; `npm run take` copies browser downloads into the channel folder.
- Restore points: the job folder is saved at every stage (deduplicated); go back from the Versions panel or by asking Claude. Restores are undoable.
- YouTube upload with your own Google Cloud OAuth client: `npm run youtube -- connect | status | videos | upload` (video, title, description, tags, thumbnail, captions; private by default).
- Connect existing channel workflow: reads your channel's videos and stats, reviews them and builds the channel files.

## 1.0.0 — 2026-12-18

First public release.

- 3D office screen with six departments and 15 agents, a simple view, day and night, and a sample job that runs without Claude.
- Live mode: Claude Code hooks and the `office` MCP server show agents, stages and approvals on the screen; decisions are made in the browser.
- Workflows: new channel, channel analysis with a master prompt (.md, .txt, .docx), add existing document, new video, new script, video results.
- Video assembly with Remotion: scenes, voice and captions to `output/video.mp4` and `captions.srt`; the finished video and thumbnails play in the approval card.
- Turkish and English: screen, agent notes and reports follow the office language.
- Providers: ai33 or ElevenLabs for voice; Google Flow, Higgsfield or Topview for images and clips; or your own files.
