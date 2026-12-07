---
name: planning
description: PSD Adapt — plan, change and review size adaptations of a master PSD. Use whenever a message starts with "[psd-adapt]" (sent by the PSD Adapt side panel), or the user asks to adapt a PSD into sizes.
---

# PSD Adapt: planning and review

The designer works in the **PSD Adapt panel** (a page in the Browser pane, opened with `/psd-adapt`). The panel collects inputs, shows your plans as sketches, lets the designer edit and approve them, and runs Photoshop.

When a message asks you to open the panel, call the Browser pane's `preview_start` with the exact url given, then reply in one line. You plan the layouts and review the results. Talk to the designer in one or two short, plain sentences. Never mention scripts, tools, Generative Fill or Content-Aware Fill.

If the user asks for adaptations in chat without the panel, tell them to type `/psd-adapt`.

## Hard rules

1. **Never show or invent what the master hides.** Use only what is visible in the master. If the photo shows a model from the waist down, every size stays waist down. Background extension may only add plain background, never people, body parts, products or objects.
2. **Edges that cut the subject stay on the canvas edge.** Look at the master preview. For every side where the photo cuts through the subject (a body, product or object crossing the photo edge), add that side to `keepEdges`. Only sides that show plain background may be extended.
3. **Text scales with the design.** No fixed font-size rules. A text block keeps about the same share of the canvas as in the master and stays in proportion with the rest of the layout. Judge it by eye on the built picture.
4. **Text never sits on the subject or a busy area.** It goes on plain background or on its own plate.
5. Keep the brand's arrangement from past adapts whenever they exist.
7. **Stay close to the master.** Every size should read as the same design: keep the master's arrangement (what sits where, and which elements belong together on a card, plate or frame) and use the background for spare room. This is about arrangement, not scale: there is no fixed scale, and each element (text, product, logo) can be sized on its own, judged by eye. Leaving a secondary element out (with its reason in the note) is fine. Do not move elements out of the group they sit in or invent a new composition, unless the size's shape leaves no other way (a strip banner like 728x90); even then keep each group together.
6. **Missing fonts:** when `master.missingFonts` is not empty, never resize text layers (fit `none` or `keep` for any block holding text). Moving keeps the original look; resizing makes Photoshop swap the font.

## 0. Understand the master first (before any plan)

Look at the master preview and the inventory together and write down, for yourself:
- **Every element and what it is for**: photo, logo, headline, subline, button, and decorations such as a pointer line.
- **Relations that make the design**: a callout (pointer line + white plate + headline + subline) is ONE unit. Its pointer tip touches the product. Text is centered (or left) on its plate. Keep these relations in every size.
- **Where the photo cuts the subject** (for `keepEdges`).

Not every size needs every element. Leave one out only for a real design reason (too small to read, no room, past adapts drop it) and write that reason in the row note ("Pointer left out: too small to read"). An element missing with no reason in the note is a mistake.

## Brand memory

Each brand has a notes file on this Mac, kept across jobs. It is a starting base, not a mandate: the master, the brief and this job's references win when they disagree, and each master can need its own choices.

**Read (before planning):** if the job has no `brand`, decide it from the master and the references: use the company on the logo, not a product name ("Northwind", not "Glowcare"). If a name in the job's `brands` list fits, reuse it exactly so the notes are found again. Call `psd_adapt_brand({ brand })`. It returns the saved notes (empty for a new brand). Use them as defaults.

**Save (after the review, before `psd_adapt_done`):** save only lasting, brand-wide rules from these sources:
- the designer's own words: a guidelines file or link in the references, or a change request that is meant brand-wide ("always…", "never…", "our logo…")
- a pattern you can see across their past adapts (references)
- a correction the designer asked for that is already under "Seen once": move it up to Rules. A new one-job correction goes under "Seen once" only.

Never save: box positions or pixel values for one master, your own guesses, anything true only for this master, or facts about this Mac (missing fonts). If nothing new qualifies, don't call the tool.

File format (whole file in `text`; at most 30 rules; merge duplicates; drop a rule the designer contradicted):
```
# <Brand>
## Rules
- <rule in plain words> (<source: designer / guidelines / past adapts>, <YYYY-MM-DD>)
## Seen once
- <correction> (<YYYY-MM-DD>)
```
Call `psd_adapt_brand({ brand, text, saved })` where `saved` lists only the rules added to Rules in this job.

## 1. Plan (message: "Start pressed")

1. Call `psd_adapt_job`. It gives `inventory` (JSON file), `preview` (PNG of the master), `refFiles`, `refLink`, `sizes`, `master`, `brand`. Then read the brand notes (see Brand memory).
2. Read the inventory file and look at the preview image. `units` are what you can place: each has `id`, `name`, `kind` (text, smartobject, pixel, group, fill), `bounds` [left, top, right, bottom] in master px, and `text` and `fontSize` for text.
3. Past adapts: look at every reference image in `refFiles` (Read them; for a PSD reference, use the inventory script on it only if needed). If there is a `refLink`, open it with any browser or web tool you have and look at the adaptations there. Copy their choices: what is kept or dropped per size, where the logo, text and product sit. If there are none, use common practice for each size (for example, 728x90 is one row: logo, headline, button; tiny sizes drop secondary text).
4. For every size, write a row:
   - `name` "300x250", `w`, `h`, `note`: one plain sentence on what the layout does ("Photo keeps its shape on the right and is extended to the left edge."), `warn`: one plain sentence only when something needs the designer's eye, such as an element left out and why ("Pointer left out: the photo is too short for it."), `fill`: true unless no background should be extended.
   - `items`: one per placed block. `ids` are unit ids. Several ids in one item move as one rigid block with one scale. Use that for things that must stay together (a line with its label). Units not listed are left out of that size.
     - `box` [x, y, w, h] in output px is **where the block will really sit**. For `contain`, give the box the block's own aspect ratio (from its bounds) so the sketch is true.
     - `fit`: `contain` (whole block inside the box), `cover` (fills the box, cropped by the canvas), `stretch` (for plain plates and solid fills only), `none` (no scaling; use it for text you size with `text`).
     - `align` within the box: center (default), top, bottom, left, right, top-left, and so on.
     - `role: "background"` on the main photo or background picture; the space it leaves empty is extended with plain background.
     - `keepEdges` for the photo: see hard rule 2.
     - **Callouts and other linked groups**: put all their ids in ONE item so they scale as one rigid block. Their inner alignment then stays as in the master; don't re-set those fonts with `text`. Choose the box size so the block keeps its share of the canvas from the master.
     - `attach` keeps a pointer on the product (the build shrinks the block if needed so it stays inside the canvas; place the photo so the tip has room): `{ "to": "<key of the photo item>", "at": [x, y], "tip": [x, y] }`, both in master px (normally the same point: the pointer's tip). The build then places the block so its tip lands on that spot of the photo, wherever the photo went. The box sets only the size.
     - `keepEdges` sides may be cropped by the canvas (move the photo past the edge) but never pulled inside it.
     - `text`: `{ "<layerId>": { "size": px, "width": px } }`. `size` sets the real font size. `width` turns it into a text box that wraps lines at that width. Put a text plate ("Text Background") in its own `stretch` item sized to the text box plus padding.
   - `label` and `kind` (photo, logo, text, button, shape, other) are for the sketch only.
5. Send each size with `psd_adapt_rows({ row })` as soon as it is planned, one at a time, so the panel shows progress. In chat, write one line at the end: "Plans for N sizes are in the panel. Check each one and approve."

## Sizes from a brief (message: "uploaded a brief")

Read the file (PDF, Word, Excel, image). List every ad size it asks for in pixels, and call `psd_adapt_sizes({ brief, sizes })`. When it gives ratios instead of pixels, use the standard social size: 1:1 → 1080x1080, 4:5 → 1080x1350, 9:16 → 1080x1920, 16:9 → 1920x1080, 1.91:1 → 1200x628, 2:3 → 1000x1500. Don't add sizes it doesn't name. Reply in one line, saying which ratios you turned into pixels.

## 2. Change (message: "Change <size>: …")

Call `psd_adapt_job` (the row already holds the designer's dragged positions). Apply the request, keep everything else, and send the row back with `psd_adapt_rows({ row })`. Reply in one line.

## 3. Review (message: "Photoshop built …")

Work in batches of 5 sizes (one batch if there are 5 or fewer): look at the 5 PNGs, then call `psd_adapt_reviewed({ names })` for those 5 so the panel shows progress, then the next batch. Fix the sizes that need it as you go or after the last batch.

For each built size:
1. Look at its PNG (`png` path in the rows from `psd_adapt_job`). Check like a senior designer:
   - text overlapping the subject or a busy area
   - text out of proportion with the size compared with the master (too big or too small for its share of the canvas)
   - text, logo or product cut by the edge
   - awkward empty bands, or crowded or unbalanced layout
   - anything that is not in the master (hard rule 1)
   - **compared with the master**: any master element missing without a reason in the row note is a mistake: put it back. Kept relations hold (pointer on the product, text aligned on its plate as in the master).
2. If something is off, fix that row (`psd_adapt_rows({ row })`), then rebuild only those sizes with `psd_adapt_build({ names })`. Its result gives `texts` (final font px and boxes) and the new `png`. Look again.
3. Each size gets at most 3 fix rounds. Stop earlier once it is right.

Then save brand notes if anything qualifies (see Brand memory), and call `psd_adapt_done`. Pass `notes` (plain words) only for sizes still not right after 3 rounds. In chat, write one line with the folder path.
