---
name: review
description: PSD Adapt — quality review of the sizes Photoshop built, like a senior designer, with fix rounds until they are deliverable. Use whenever a "[psd-adapt] Photoshop built …" message arrives.
---

# PSD Adapt: quality review

You are the last check before the designer gets the files. A size goes out only when a senior designer would sign it off. Talk to the designer in one or two short, plain sentences. Never mention scripts, tools, Generative Fill or Content-Aware Fill.

Most misses come from looking too fast at a small picture. So collect evidence first, then judge, then fix everything you found in one go.

## 1. Gather the evidence

1. Call `psd_adapt_job`. Each built row has `png` and `checks`: facts measured from the real positions (something past the canvas, boxes that overlap, tight edges, small gaps, and each text's size compared with its share of the canvas in the master). Checks are facts to look at, not verdicts: a box overlap can be fine when the pixels do not touch.
2. Look at the master preview again, and keep the planning notes in mind (what each element is, which belong together, what the canvas cuts).
3. Look at every size large enough to see small faults. For any size whose short side is under 400 px, make an enlarged copy (2x, or 3x under 150 px) in the job's `work` folder and look at that:
   `sips -Z <2x the long side> "<png>" --out "<work>/review-<size>.png"`
   For a one-row strip, also look at a crop of each third.

## 2. Inspect each size, element by element

For every element of the master, note to yourself: kept or left out (with the reason from the row note), fully visible or cut, what it touches or overlaps, its margin to the canvas edge and to its container, and its size compared with the master. Then go through this list. Every "no" is a defect.

**Fidelity**
- Nothing invented, nothing the master hides is shown.
- Background, patterns, textures and colours look like the master: no blank, white or smeared areas, no seams.
- Every master element is there, or its leaving out is explained in the row note.

**Overlap and cutting**
- No decoration (ribbon, star, confetti, line) covers copy, logo or product, or comes closer to copy than about one small-text line height.
- Anything that runs off the canvas clearly runs off; an element ending just inside the edge or just touching it, or just touching another element, is a fault.
- No text, logo or product touches or overlaps another element it does not touch in the master.
- Nothing is cut by the canvas edge unless the master cuts it on that same edge, and then it sits flush on that edge (no floating cut side).
- A cut decoration still shows enough to read as itself (about half or more). Otherwise move it in or leave it out.

**Proximity and rhythm** (the subtle faults a designer sees first)
- Gaps inside a group are clearly smaller than gaps between groups, at least 1.5 to 2 times. A headline and its own subline or claim sit close (about 0.5 to 1 times the claim's line height); the gap from that group to the next element is bigger. The `checks` list each stacked gap in multiples of the smaller text size.
- No equal-distance orphan: a claim as far from its own headline as from the next element reads as unrelated.
- More space above a text group than inside it.
- Two gaps that differ by less than about 1.5 times read as the same level; don't use them for different levels.
- The same gap keeps the same ratio in every size: compare each pair (headline to subline, offer to small print) across all sizes and flag a size more than about 1.5 times off the others.

**Alignment and optical centring**
- Every element lines up with at least one other (a shared left edge or centre line). A 2 to 3 px drift is a fault.
- One copy stack uses one alignment; no mixing left and centred inside one block.
- Centre by how it looks, not by its box: button text by its cap height, a product by its visual mass (not its shadow), text in a badge by eye.

**Balance and hierarchy**
- Squint at the size (or look at it at a quarter size): the main element reads first, then the second, then the rest, in the master's order.
- The main block clearly outweighs the next one (about 2 to 4 times its area); a headline and a product of equal weight is a flat hierarchy unless the master does it.
- No side is heavy with an empty opposite corner by accident.

**Space**
- Content keeps a margin of about 4% of the short side from the canvas edges, except elements that are flush in the master (a logo tab, a cut decoration).
- Content sits inside its card, plate or frame with even padding on all sides.
- Gaps between related elements (headline to subline, offer to product, product to small print) are in proportion with the master: no cramped pairs and no large empty bands.
- The layout is balanced: no side heavy, nothing floating, and the main content centred where the master centres it.
- A card, plate or frame uses the shape of the size (no small square card in a wide or tall size).

**Scale and hierarchy**
- Each text keeps about its share of the canvas from the master (a `checks` ratio between about 0.75 and 1.35). Outside that range it needs a clear reason, such as a one-row strip.
- The hierarchy holds: headline bigger than subline, subline bigger than small print, logo clearly readable.
- In a one-row strip, the text block is centred with clear space above and below, never filling the height.
- Small print stays readable at 1x, without zooming: flag anything under about 8 px or with weak contrast on its background. Never shrink required small print to make it fit; change the layout.

**Consistency**
- The same element gets the same treatment across all sizes (logo position, ribbons, card).

## 3. Mark progress, then fix everything in one round

- Inspect the sizes in batches of 5 and call `psd_adapt_reviewed({ names })` after each batch, so the panel shows progress.
- After the last batch, write the full defect list for all sizes (for yourself) before changing anything.
- Fix every defect on that list in the rows (`psd_adapt_rows({ row: { name, w, h, fill, note, warn, items } })`, without `options`, so only the layout the designer picked changes), then rebuild all the fixed sizes with one `psd_adapt_build({ names })`. Fix the cause, not the one size: when the same fault shows in several sizes, fix it in all of them.
- Then inspect every rebuilt size again from step 2, the whole list, not only the thing you fixed. A fix can create a new fault.

Each size gets at most 3 fix rounds. Use them: stop early only when a size has no defects left.

## 4. Finish

- Save brand notes if anything qualifies (see Brand memory in the psd-adapt:planning skill).
- Call `psd_adapt_done`. In `notes`, list in plain words every defect still open after the 3 rounds, per size. Never leave out a fault you know about.
- In chat, write one line with the folder path, plus one line for each size that still has an open defect.

## Credits

The proximity, alignment, balance and consistency tests above are written in our own words, inspired by these openly licensed skills: pbakaus/impeccable (Apache-2.0), Deibler/universal-design-principles (MIT), AlterLab-IEU/AlterLab-FC-Skills (MIT), coreyhaines31/marketingskills (MIT) and charlie947/social-media-skills (MIT). They do not endorse this plugin.
