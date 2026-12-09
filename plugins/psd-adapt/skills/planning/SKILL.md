---
name: planning
description: PSD Adapt — plan and change size adaptations of a master PSD (the review is the psd-adapt:review skill). Use whenever a message starts with "[psd-adapt]" (sent by the PSD Adapt side panel), or the user asks to adapt a PSD into sizes.
---

# PSD Adapt: planning

The designer works in the **PSD Adapt panel** (a page in the Browser pane, opened with `/psd-adapt`). The panel collects inputs, shows your plans as sketches, lets the designer edit and approve them, and runs Photoshop.

When a message asks you to open the panel, call the Browser pane's `preview_start` with the exact url given, then reply in one line. You plan the layouts and review the results. Talk to the designer in one or two short, plain sentences. Never mention scripts, tools, Generative Fill or Content-Aware Fill.

If the user asks for adaptations in chat without the panel, tell them to type `/psd-adapt`.

## Hard rules

1. **Never show or invent what the master hides.** Use only what is visible in the master. If the photo shows a model from the waist down, every size stays waist down. Background extension may only add plain background, never people, body parts, products or objects.
2. **Anything the canvas cuts stays cut on the same edge.** Look at the master preview. For every element the master's canvas edge cuts (a photo cutting through a body or product, a decoration or plate running off the edge), add those sides to its `keepEdges`: the cut side then sits exactly on the same canvas edge in every size. Never float a cut side inside the canvas, and never start a box past the edge to "bleed" it by hand. If that edge has no room for it in a size, leave the element out and say why. Only photo sides that show plain background may be extended.
3. **Text scales with the design.** No fixed font-size rules. A text block keeps about the same share of the canvas as in the master and stays in proportion with the rest of the layout. Judge it by eye on the built picture.
4. **Text never sits on the subject or a busy area.** It goes on plain background or on its own plate.
5. Keep the brand's arrangement from past adapts whenever they exist.
6. **Missing fonts:** when `master.missingFonts` is not empty, never resize text layers (fit `none` or `keep` for any block holding text). Moving keeps the original look; resizing makes Photoshop swap the font.
7. **Stay close to the master.** Every size should read as the same design: keep the master's arrangement (what sits where, and which elements belong together on a card, plate or frame) and use the background for spare room. This is about arrangement, not scale: there is no fixed scale, and each element (text, product, logo) can be sized on its own, judged by eye. Leaving a secondary element out (with its reason in the note) is fine. Do not move elements out of the group they sit in or invent a new composition, unless the size's shape leaves no other way (a strip banner like 728x90); even then keep each group together. A container is not a rigid group: extend it (rule 11) and place its content inside it.
8. **The background is the bottom layer that covers the whole canvas.** Give `role: "background"` only to a solid layer (a photo, a colour, a texture) that covers the master's canvas. A pattern, overlay, glow or texture with see-through parts that sits on it is a normal item placed after it (same box, `fit: "cover"`). When the background layer covers the whole size, set the row's `fill: false`: nothing needs extending, and see-through parts must never be filled.
9. **Decorations never cover copy, logo or product.** Ribbons, stars, confetti, lines and similar sit in free space or overlap only what they overlap in the master (a frame edge, the background).
10. **Content stays inside its container.** Elements that sit on a card, plate or frame in the master stay inside it with even padding, at least about 4% of the size's short side.
11. **A container takes the shape of the size.** A card, plate or frame whose own picture has a repeating or plain edge (a scalloped card, a rounded panel, a plate) gets its own item with `fit: "extend"`: it fills its box by repeating its middle, so its edge pattern stays even. Then place the content in it in separate items, arranged for that shape: a wide card can hold the offer on one side and the product on the other, a tall card stacks them; keep the master's reading order and alignment. Do not leave a small square card floating in a wide or tall size. `extend` needs exactly one picture layer.
12. **No element crowds the canvas.** Keep a margin of at least about 4% of the short side between content and the canvas edges, except where the master itself puts that element flush on an edge (a logo tab hanging from the top, a cut decoration). In a one-row strip (like 728x90) text keeps the same treatment: the offer block uses at most about 70% of the strip's height, centred, with clear space above and below.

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
4. For every size, plan **one to three layouts**. The designer flips through them in the panel and picks one.
   - **Layout 1 is your recommendation**: the one closest to the master (hard rule 7). Every size has it.
   - **Add layouts 2 and 3 only when they are genuinely good**: a real alternative (the product on the other side, text above instead of beside, a different element dropped for room) that obeys every hard rule, keeps the master's elements, groups and reading order, and that a designer could pick without regret. Never force one: a small nudge of layout 1, or a layout that breaks a rule or looks worse, is not an option. When the size's shape allows only one good way (a thin strip, or a shape very close to the master's), send just layout 1.
   - Each layout is `{ note, warn?, items }` as described below; the size's `options` lists them in order, best first.
   Write each layout like this:
   - `name` "300x250", `w`, `h`, `note`: one plain sentence on what the layout does ("Photo keeps its shape on the right and is extended to the left edge."), `warn`: one plain sentence only when something needs the designer's eye, such as an element left out and why ("Pointer left out: the photo is too short for it."), `fill`: true unless no background should be extended.
   - `items`: one per placed block. `ids` are unit ids. Several ids in one item move as one rigid block with one scale. Use that for things that must stay together (a line with its label). Units not listed are left out of that size.
     - `box` [x, y, w, h] in output px is **where the block will really sit**. For `contain`, give the box the block's own aspect ratio (from its bounds) so the sketch is true.
     - `fit`: `contain` (whole block inside the box), `cover` (fills the box, cropped by the canvas), `stretch` (for plain plates and solid fills only), `none` (no scaling; use it for text you size with `text`). `extend` (one card, plate or frame layer fills the box by repeating its middle; see rule 11).
     - `align` within the box: center (default), top, bottom, left, right, top-left, and so on.
     - `role: "background"` on the main photo or background picture (see hard rule 8); the space it leaves empty is extended with plain background when `fill` is true.
     - `keepEdges` for every element the master's canvas cuts: see hard rule 2. The build puts those sides flush on the canvas edge; the box sets the size.
     - **Callouts and other linked groups** (a pointer with its label, a badge with its text; not a container with content, see rule 11): put all their ids in ONE item so they scale as one rigid block. Their inner alignment then stays as in the master; don't re-set those fonts with `text`. Choose the box size so the block keeps its share of the canvas from the master.
     - `attach` keeps a pointer on the product (the build shrinks the block if needed so it stays inside the canvas; place the photo so the tip has room): `{ "to": "<key of the photo item>", "at": [x, y], "tip": [x, y] }`, both in master px (normally the same point: the pointer's tip). The build then places the block so its tip lands on that spot of the photo, wherever the photo went. The box sets only the size.
     - `keepEdges` sides may be cropped by the canvas (move the photo past the edge) but never pulled inside it.
     - `text`: `{ "<layerId>": { "size": px, "width": px } }`. `size` sets the real font size. `width` turns it into a text box that wraps lines at that width. Put a text plate ("Text Background") in its own `stretch` item sized to the text box plus padding.
   - `label` and `kind` say what the block is; the panel draws it with that kind's icon and colour, and the checks use it. Kinds: `bg` (background picture or colour), `photo` (product or object), `model` (person), `logo`, `headline`, `sub` (subheadline), `body` (body text), `claim` (offer or claim line), `price`, `badge` (a sticker such as "-50%"), `cta` (button), `icons` (a row of icons), `foot` (small print, footnote, legal), `shape` (decoration: ribbons, stars, lines, frames, cards). A texture, pattern or glow laid over the whole background is `bg` too. A block of several layers takes the kind of its main part.
5. Send each size with `psd_adapt_rows({ row: { name, w, h, fill, options: [layout1, …] } })` (one, two or three layouts) as soon as its layouts are planned, one at a time, so the panel shows progress. The result may list facts to check for that size (things past the canvas, overlaps, tight edges, gaps): fix each real problem and send the row again before planning the next size. In chat, write one line at the end: "Plans for N sizes are in the panel. Check each one and approve."

## Sizes from a brief (message: "uploaded a brief")

Read the file (PDF, Word, Excel, image). List every ad size it asks for in pixels, and call `psd_adapt_sizes({ brief, sizes })`. When it gives ratios instead of pixels, use the standard social size: 1:1 → 1080x1080, 4:5 → 1080x1350, 9:16 → 1080x1920, 16:9 → 1920x1080, 1.91:1 → 1200x628, 2:3 → 1000x1500. Don't add sizes it doesn't name. Reply in one line, saying which ratios you turned into pixels.

## 2. Change (message: "Change <size>: …")

Call `psd_adapt_job` (the row already holds the designer's dragged positions). Apply the request to the size's current layout (the row's `items`, which is the layout the designer picked), keep everything else, and send it back with `psd_adapt_rows({ row: { name, w, h, fill, note, warn, items } })`, without `options`: that replaces only the picked layout. Reply in one line.

## 3. Review (message: "Photoshop built …")

Follow the **psd-adapt:review** skill.
