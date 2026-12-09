# PSD Adapt

Adapt one master Photoshop file into many ad sizes, with Claude and Photoshop on your Mac.

You give it a layered PSD and the sizes you need. Claude plans each size as a simple sketch, you check and adjust the sketches, and Photoshop builds every size as a layered PSD and a PNG. Claude then looks at each result and fixes what is off before you get the files.

## What you need

- A Mac with **Adobe Photoshop** installed (2024 or later). Sign in to Adobe so Photoshop can fill extended backgrounds.
- The **Claude desktop app** with Claude Code (the **Code** tab). The regular chat cannot run it, because it has to work with Photoshop on your Mac.
- The fonts used in your PSDs, installed on the Mac.

## Install

**Easiest: let Claude do it.** In the Claude desktop app, open the **Code** tab, pick any folder, and send Claude this message:

```
Set up PSD Adapt for me by following https://raw.githubusercontent.com/rocketium/rocketium-claude-plugins/main/plugins/psd-adapt/SETUP.md
```

Claude checks your Mac and Photoshop, installs the plugin, runs a short test, shows you how to use it, and tells you when everything is ready. The steps it follows are in [SETUP.md](SETUP.md).

**By hand.** In the **Code** tab:

1. Click **+** next to the prompt box, then **Plugins**.
2. **Add marketplace**: `rocketium/rocketium-claude-plugins`
3. **Add plugin**: `psd-adapt`

Or from a terminal:

```bash
claude plugin marketplace add rocketium/rocketium-claude-plugins
claude plugin install psd-adapt@rocketium-claude-plugins
```

Then start a new Code session so the plugin loads.

## Use it

1. In the **Code** tab, pick any folder and type `/psd-adapt`. The PSD Adapt panel opens on the right.
2. **Set up**: choose the master PSD or PSB, add sizes (type them, like `300x250, 728x90`, or upload a brief and Claude finds the sizes in it), and optionally add references such as earlier resizes or brand guidelines. Choose where to save, or keep the default.
3. **Review**: Claude sends a sketch for every size, with up to three layouts when there is more than one good way to arrange it (the first is its recommendation). Swipe or use the arrows to pick a layout, then approve it. Click a sketch to open the editor: move and resize blocks, hide or delete a layer, or tell Claude what to change.
4. **Build**: Photoshop builds each size. Keep Photoshop open; you can use other apps meanwhile. Claude then reviews every size like a senior designer (spacing, alignment, margins, overlaps, cut-off elements, text size compared with the master), marks each batch of five done in the panel, and fixes what is off, up to three rounds per size.
5. **Done**: click a size to see it full size. The folder path is shown with a Copy path button.

The first time, macOS asks whether Claude may control Adobe Photoshop. Click **OK**.

## Where files go

| What | Where |
| --- | --- |
| Finished sizes | The folder you choose, or `~/Downloads/PSD Adapt/<master name and time>` by default. Inside it: a `PSD` folder with the layered files and a `PNG` folder with the pictures. Files are named `<master>_<size>`; an existing file is never overwritten (a new one gets `_2`). |
| Brand notes | `~/Library/Application Support/PSD Adapt/Brand memory/<Brand>.md`: one plain file per brand, which you can open, edit or delete. |
| Working files | `~/Library/Application Support/PSD Adapt/work` and `uploads`. Safe to delete between jobs. |

## Brand notes

Claude works out the brand from the master file (the company on the logo) and keeps a short notes file per brand on your Mac. It saves only lasting rules: ones you wrote (a guidelines file or a request such as "always keep the logo top left"), patterns it sees across your past adapts, and a correction you asked for in two jobs. It never saves positions for one file or its own guesses. Next time, the notes are a starting point; the master and the current brief still win.

## What it will not do

- It never shows or invents anything the master hides. If the photo shows a model from the waist down, every size stays waist down. Extended areas only get plain background.
- It does not change your master file. Each size is built from a private copy.

## Privacy: what stays on your Mac and what is sent out

**Stays on your Mac**
- The panel and the small page server behind it. The server answers only your own computer (127.0.0.1) and needs a one-time key.
- Your master file (PSD Adapt opens a private copy), the finished PSDs and PNGs, the brand notes, and the working files (including the small layer pictures the editor shows).

**Sent to Anthropic (Claude)**, as part of your Claude session and under your Claude plan's terms:
- the master's layer list (layer names, text, positions and sizes) and a preview picture of the master;
- the sizes you ask for, and any brief, reference file or link you add;
- the picture of every size Photoshop builds, so Claude can check and fix it.

If a file is confidential, check that sharing it with Claude is allowed before you use it here.

**Sent to Adobe**, only when a size needs more background than the master has:
- Photoshop's Generative Fill sends the area being filled, with the picture around it, to Adobe's online service. It needs you signed in to Adobe and uses your Adobe generative credits.
- If Generative Fill is not available, Content-Aware Fill runs on your Mac instead and nothing is sent.
- PSD Adapt starts Generative Fill through a Photoshop scripting command that Adobe has not documented. A Photoshop update may change it; if it stops working, PSD Adapt falls back to Content-Aware Fill.

## Time and cost

The finish screen shows the total time and the Claude usage cost for the job. Generative Fill uses Adobe credits, billed by Adobe and not included.

## Troubleshooting

- **"This panel lost its connection"**: type `/psd-adapt` again. Your job is kept.
- **Photoshop does not respond**: open Photoshop, then press Try again. Check System Settings › Privacy & Security › Automation and allow Claude to control Adobe Photoshop.
- **"A font isn't on this Mac"**: install the font, or Claude keeps text at its master size so Photoshop does not swap the font.

## How it is built

| Path | What it does |
| --- | --- |
| `.claude-plugin/plugin.json` | Plugin manifest. |
| `.claude-plugin/marketplace.json` | Makes this repository installable as a marketplace. |
| `hooks/register.tsx` | The plugin: the `/psd-adapt` command, the tools Claude calls (`psd_adapt_job`, `psd_adapt_rows`, `psd_adapt_sizes`, `psd_adapt_build`, `psd_adapt_reviewed`, `psd_adapt_brand`, `psd_adapt_done`), the job state, and running Photoshop. |
| `skills/planning/SKILL.md` | How Claude plans and changes sizes (one to three layouts each), and how it keeps brand notes. |
| `skills/review/SKILL.md` | How Claude reviews the built sizes and fixes them. |
| `ui/index.html`, `ui/fonts/` | The panel page and its fonts (bundled, so the panel loads nothing from the internet). |
| `scripts/server.pl` | Serves the panel on 127.0.0.1 (stock macOS Perl, no installs). |
| `scripts/ps.sh`, `scripts/*.jsx`, `scripts/lib.jsxinc` | Photoshop scripts: read the master's layers, make small pictures of them for the editor, and build one size. |
| `types/index.d.ts` | Types for the plugin's saved state. |

## Licence

MIT. See [LICENSE](LICENSE).

The panel fonts (DM Sans, Source Serif 4, JetBrains Mono, DM Serif Display) are under the SIL Open Font License 1.1; their licences are in `ui/fonts/`. The review checks are written in our own words, inspired by these openly licensed skills: pbakaus/impeccable (Apache-2.0), Deibler/universal-design-principles, AlterLab-IEU/AlterLab-FC-Skills, coreyhaines31/marketingskills and charlie947/social-media-skills (MIT). They do not endorse this plugin.
