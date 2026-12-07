# Set up PSD Adapt (instructions for Claude)

A designer gave you this file so you can install and set up **PSD Adapt** for them. Follow the steps in order. Do the checks yourself with your shell tool; ask the designer only for the clicks they must make. Talk in short, plain sentences, no jargon. Never print or ask for passwords.

PSD Adapt adapts one master Photoshop file into many ad sizes. It lives in this public repository: https://github.com/rocketium/rocketium-claude-plugins (folder `plugins/psd-adapt`).

Start by telling the designer, in one line, that you will check their Mac and Photoshop, install PSD Adapt, run a short test, and then show them how to use it.

## 1. Check the Mac

```bash
uname -s && sw_vers -productVersion
```

It must say `Darwin` (macOS). If not, stop: PSD Adapt works only on a Mac.

## 2. Check Photoshop

```bash
ls -d /Applications/Adobe\ Photoshop*/Adobe\ Photoshop*.app 2>/dev/null
for a in /Applications/Adobe\ Photoshop*/Adobe\ Photoshop*.app; do echo "$a: $(defaults read "$a/Contents/Info" CFBundleShortVersionString 2>/dev/null)"; done
```

- Nothing found: stop and tell the designer to install Photoshop from the Adobe Creative Cloud app, then send you this file again.
- Found: note the newest version. Version 25 (Photoshop 2024) or later is needed. If only an older one is there, ask them to update it in Creative Cloud.

## 3. Check the tools PSD Adapt uses

These come with macOS; nothing needs installing.

```bash
/usr/bin/perl -e 'print "perl ok\n"' && command -v osascript
```

If either is missing, tell the designer this Mac is missing standard macOS tools and stop.

## 4. Install the plugin

If the `claude` command is available, install from the terminal:

```bash
command -v claude && claude plugin marketplace add rocketium/rocketium-claude-plugins
claude plugin install psd-adapt@rocketium-claude-plugins
claude plugin list
```

- If it says the marketplace or plugin is already there, update instead: `claude plugin marketplace update rocketium-claude-plugins` then `claude plugin update psd-adapt@rocketium-claude-plugins`.
- `claude plugin list` must show `psd-adapt@rocketium-claude-plugins` as enabled.

If `claude` is not available, ask the designer to do it in the app (one step at a time, wait for "done"):

1. Click **+** next to the prompt box, then **Plugins**.
2. **Add marketplace**: `rocketium/rocketium-claude-plugins`
3. **Add plugin**: `psd-adapt`

## 5. Test that Claude can talk to Photoshop

PSD Adapt drives Photoshop with small scripts. Test that now:

1. Tell the designer: "I'm opening Photoshop for a quick test. If macOS asks whether Claude may control Adobe Photoshop, click **OK**."
2. Run (it starts Photoshop if needed; the first start can take a minute):

```bash
osascript -e 'with timeout of 300 seconds' -e 'tell application id "com.adobe.Photoshop" to do javascript "app.version"' -e 'end timeout'
```

- It prints a version number: the test passed.
- Error `-1743` or "not allowed": the designer clicked **Don't Allow** or missed the prompt. Ask them to open **System Settings › Privacy & Security › Automation**, find **Claude**, and turn on **Adobe Photoshop**. Then run the test again.
- Error `-600` or a timeout: Photoshop was still starting, or a dialog is open in it. Ask them to open Photoshop, close any dialog (sign-in, updates, "what's new"), then run the test again.
- Photoshop asks them to sign in: they should sign in to Adobe. Generative Fill (used to extend backgrounds) needs it.

## 6. Two quick reminders for the designer

- **Fonts**: the fonts used in their PSDs must be installed on this Mac. Otherwise Photoshop swaps the font.
- **Adobe sign-in**: signed in to Adobe = Photoshop can fill extended backgrounds with Generative Fill (uses their Adobe generative credits). If it is not available, PSD Adapt fills on the Mac instead, with Content-Aware Fill.

## 7. Show them how to use it

Explain this simply, in your own words, in a short message:

1. A plugin loads when a session starts, so they should **start a new Code session** (any folder) and type `/psd-adapt`. The PSD Adapt panel opens on the right.
2. **Set up**: choose the master PSD or PSB. Add sizes: type them (`300x250, 728x90, 1080x1920`) or upload a brief and Claude finds the sizes in it. Optionally add references, such as earlier resizes or brand guidelines. Choose where to save, or keep the default (`Downloads/PSD Adapt`).
3. **Review**: Claude sends one sketch per size. Approve it, or click it to drag and resize boxes, hide elements, or type what to change ("make the logo bigger", "move the offer to the top").
4. **Build**: Photoshop builds each size. Keep Photoshop open; they can use other apps meanwhile. Claude checks the results in batches of five and fixes what is off.
5. **Done**: click a size to see it full size. The folder holds a `PSD` folder (layered files) and a `PNG` folder. Their master file is never changed.

Ideas to play with on the first try:
- Start with a clean master and 3 to 5 sizes of different shapes (a square, a wide banner, a tall story) to see how it rearranges.
- Ask for a change in plain words on one sketch and see it update.
- Add an old resize of the same brand as a reference, and Claude copies its choices.
- Tell Claude a lasting rule, such as "always keep the logo top left". It remembers rules like that per brand, in a plain notes file they can open and edit: `~/Library/Application Support/PSD Adapt/Brand memory`.
- The finish screen shows how long the job took and what it cost in Claude usage.

What it will not do: it never invents or reveals anything the master hides (a cropped model stays cropped), and extended areas only get plain background.

Privacy, in one line: the layer list, a preview of the master and the built sizes go to Claude so it can plan and check; background fill may go to Adobe; everything else stays on the Mac. Details are in the README: https://github.com/rocketium/rocketium-claude-plugins/tree/main/plugins/psd-adapt#privacy-what-stays-on-your-mac-and-what-is-sent-out

## 8. Finish

If every step passed, end with exactly this, followed by the one-line reminder to start a new Code session and type `/psd-adapt`:

> Yeah, everything is ready. You can start working with it.

If a step did not pass, do not say that. Say plainly which step is left and what the designer has to do, and offer to run the check again once they have done it.
