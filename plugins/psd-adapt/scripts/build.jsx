// Builds one size from the master. PARAMS: {psd, outPng, outPsd, layout}
// layout: {name, w, h, items:[{ids:[layerId..], box:[x,y,w,h], fit:"contain"|"cover"|"stretch"|"none"|"keep", align:"center"|"top"|"bottom"|"left"|"right"|"top-left"..., role:"background"?}], fill:true|false}
// Items move as rigid blocks (one scale for all ids in an item). Layers in no item are deleted.
(function () { try {
  var P = PARAMS, L = P.layout, notes = [];
  app.displayDialogs = DialogModes.NO; app.preferences.rulerUnits = Units.PIXELS; app.preferences.typeUnits = TypeUnits.PIXELS;
  // always work on a private copy of the file, never on a document the designer has open
  var tmp = new File(Folder.temp + "/psdadapt-" + (new Date().getTime()) + ".psd"); new File(P.psd).copy(tmp);
  var doc = app.open(tmp); app.activeDocument = doc;
  var W = px(doc.width), H = px(doc.height);
  try {
    unArtboard(doc);
    var byId = {}; (function idx(c) { for (var i = 0; i < c.layers.length; i++) { var l = c.layers[i]; byId[l.id] = l; if (l.typename == "LayerSet") idx(l); } })(doc);
    var keep = {}; for (var i = 0; i < L.items.length; i++) for (var j = 0; j < L.items[i].ids.length; j++) keep[L.items[i].ids[j]] = true;
    // delete everything not kept (keep groups that still hold something kept)
    (function prune(c) {
      for (var i = c.layers.length - 1; i >= 0; i--) { var l = c.layers[i];
        if (keep[l.id]) { l.visible = true; continue; }
        if (l.typename == "LayerSet") { prune(l); if (l.layers.length == 0) l.remove(); else l.visible = true; }
        else l.remove();
      }
    })(doc);
    // never use pixels the master does not show: rasterize smart objects and keep only what is inside the master canvas
    for (var k in keep) { var kl = byId[k]; if (kl && kl.typename != "LayerSet") { var kind = kindOf(kl); if (kind == "smartobject" || kind == "pixel") byId[k] = clipToCanvas(doc, kl); } }
    // work on a big canvas so nothing is clipped while measuring (master sits at offset W,H)
    doc.resizeCanvas(UnitValue(3 * W, "px"), UnitValue(3 * H, "px"), AnchorPosition.MIDDLECENTER);
    var bgLayer = null, got = [], texts = [];
    // items attached to another item (a callout pointing at the product) are placed after it
    var order = [], placed = {};
    for (var i = 0; i < L.items.length; i++) if (!L.items[i].attach) order.push(L.items[i]);
    for (var i = 0; i < L.items.length; i++) if (L.items[i].attach) order.push(L.items[i]);
    for (var i = 0; i < order.length; i++) {
      var it = order[i], ls = [], U = null;
      if (it.fit == "keep") { got.push({ ids: it.ids, kept: true }); continue; } // keep as it is (fill and adjustment layers that cover any canvas)
      // text overrides: real font size and line width (paragraph text wraps lines), set before measuring
      if (it.text) for (var tk in it.text) { var tl = byId[tk], to = it.text[tk]; if (!tl || kindOf(tl) != "text") continue;
        try { if (to.width) { if (tl.textItem.kind != TextType.PARAGRAPHTEXT) tl.textItem.kind = TextType.PARAGRAPHTEXT; tl.textItem.width = UnitValue(to.width, "px"); tl.textItem.height = UnitValue(Math.max(200, (to.size || 40) * 8), "px"); }
              if (to.size) { var old = px(tl.textItem.size), k = to.size / old;
                // a text box (paragraph) must grow with its font or the words get cut off
                if (!to.width && tl.textItem.kind == TextType.PARAGRAPHTEXT && k > 1) { tl.textItem.width = UnitValue(px(tl.textItem.width) * k * 1.05, "px"); tl.textItem.height = UnitValue(px(tl.textItem.height) * k * 1.3, "px"); }
                tl.textItem.size = UnitValue(to.size, "px"); } } catch (e) { notes.push("text " + tk + ": " + e); } }
      for (var j = 0; j < it.ids.length; j++) { var l = byId[it.ids[j]]; if (!l) { notes.push("layer " + it.ids[j] + " not found"); continue; }
        var b = bnds(l); if (b[2] - b[0] < 1 || b[3] - b[1] < 1) continue;
        // a layer clipped to another one (a tone adjustment on the product) moves with it but does not widen the block
        var clip = false; try { clip = l.typename != "LayerSet" && l.grouped && it.ids.length > 1; } catch (e) {}
        ls.push({ l: l, b: b, clip: clip }); if (clip) continue; U = U ? [Math.min(U[0], b[0]), Math.min(U[1], b[1]), Math.max(U[2], b[2]), Math.max(U[3], b[3])] : b.slice(0); }
      if (!U) continue;
      var uw = U[2] - U[0], uh = U[3] - U[1], bx = it.box[0] + W, by = it.box[1] + H, bw = it.box[2], bh = it.box[3];
      var fit = it.fit || "contain", sx, sy;
      if (fit == "none") { sx = sy = 1; }
      else if (fit == "stretch") { sx = bw / uw; sy = bh / uh; }
      else { sx = sy = (fit == "cover") ? Math.max(bw / uw, bh / uh) : Math.min(bw / uw, bh / uh); }
      // keepEdges: sides where the photo cuts through the subject; those edges stay on the canvas edge so nothing is invented there
      var ke = {}, kel = it.keepEdges || []; for (var q = 0; q < kel.length; q++) ke[kel[q]] = true;
      if (ke.top && ke.bottom) { sy = Math.max(sy, L.h / uh); if (fit != "stretch") sx = sy; }
      if (ke.left && ke.right) { sx = Math.max(sx, L.w / uw); if (fit != "stretch") sy = sx; }
      var nw = uw * sx, nh = uh * sy, al = it.align || "center";
      var tx = bx + (bw - nw) / 2, ty = by + (bh - nh) / 2;
      if (al.indexOf("left") >= 0) tx = bx; if (al.indexOf("right") >= 0) tx = bx + bw - nw;
      if (al.indexOf("top") >= 0) ty = by; if (al.indexOf("bottom") >= 0) ty = by + bh - nh;
      // a kept edge may be cropped by the canvas but never pulled inside it (no gap to fill on that side)
      if (ke.top) ty = Math.min(ty, H); if (ke.bottom) ty = Math.max(ty, H + L.h - nh);
      if (ke.left) tx = Math.min(tx, W); if (ke.right) tx = Math.max(tx, W + L.w - nw);
      // attach: put this item's tip (master px) on the spot `at` (master px) of the item it points at, wherever that item went
      if (it.attach && placed[it.attach.to]) { var pp = placed[it.attach.to], at = it.attach.at, tip = it.attach.tip || at;
        var gx = pp.tx + (at[0] + W - pp.U[0]) * pp.sx, gy = pp.ty + (at[1] + H - pp.U[1]) * pp.sy;
        // shrink the block (never grow it) until it fits inside the canvas with a margin around the pinned tip
        var m = Math.max(4, Math.round(Math.min(L.w, L.h) * 0.04)), tl = tip[0] + W - U[0], tr = U[2] - (tip[0] + W), tt = tip[1] + H - U[1], tb = U[3] - (tip[1] + H);
        var lim = sx;
        if (tl > 0) lim = Math.min(lim, (gx - W - m) / tl); if (tr > 0) lim = Math.min(lim, (W + L.w - m - gx) / tr);
        if (tt > 0) lim = Math.min(lim, (gy - H - m) / tt); if (tb > 0) lim = Math.min(lim, (H + L.h - m - gy) / tb);
        if (lim > 0 && lim < sx) { notes.push("pointer block shrunk to fit: " + Math.round(lim * 1000) / 1000); sx = sy = lim; nw = uw * sx; nh = uh * sy; }
        if (lim <= 0) notes.push("pointer tip lands outside the canvas: move the photo");
        tx = gx - (tip[0] + W - U[0]) * sx; ty = gy - (tip[1] + H - U[1]) * sy; }
      if (it.key) placed[it.key] = { tx: tx, ty: ty, sx: sx, sy: sy, U: U };
      for (var j = 0; j < ls.length; j++) { var l = ls[j].l, b = ls[j].b;
        if (Math.abs(sx - 1) > 0.0005 || Math.abs(sy - 1) > 0.0005) { try { l.resize(sx * 100, sy * 100, AnchorPosition.TOPLEFT); } catch (e) { if (!ls[j].clip) throw e; } }
        var nb = bnds(l), wantL = tx + (b[0] - U[0]) * sx, wantT = ty + (b[1] - U[1]) * sy;
        try { l.translate(UnitValue(Math.round(wantL - nb[0]), "px"), UnitValue(Math.round(wantT - nb[1]), "px")); }
        catch (e) { if (!ls[j].clip) throw e; notes.push("clipped layer " + l.id + " not moved: " + e); }
      }
      if (it.role == "background" && ls.length) bgLayer = ls[0].l;
      for (var j = 0; j < ls.length; j++) if (kindOf(ls[j].l) == "text") { var tl2 = ls[j].l; try { var tb = bnds(tl2); texts.push({ id: tl2.id, text: String(tl2.textItem.contents).slice(0, 60), sizePx: Math.round(px(tl2.textItem.size) * sy * 10) / 10, lines: String(tl2.textItem.contents).split(/\r|\n/).length, box: [Math.round(tb[0] - W), Math.round(tb[1] - H), Math.round(tb[2] - tb[0]), Math.round(tb[3] - tb[1])] }); } catch (e) {} }
      got.push({ ids: it.ids, scale: sx, at: [Math.round(tx - W), Math.round(ty - H), Math.round(nw), Math.round(nh)] });
    }
    doc.crop([UnitValue(W, "px"), UnitValue(H, "px"), UnitValue(W + L.w, "px"), UnitValue(H + L.h, "px")]);
    var filled = "none";
    if (L.fill !== false && bgLayer && bgLayer.typename != "LayerSet") filled = fillGaps(doc, bgLayer, notes);
    var outPng = P.outPng, outPsd = P.outPsd;
    var po = new PNGSaveOptions(); po.compression = 6; doc.saveAs(new File(outPng), po, true, Extension.LOWERCASE);
    var so = new PhotoshopSaveOptions(); so.layers = true; doc.saveAs(new File(outPsd), so, true, Extension.LOWERCASE);
    return toJSON({ ok: true, name: L.name, png: outPng, psd: outPsd, filled: filled, items: got, texts: texts, notes: notes });
  } finally { doc.close(SaveOptions.DONOTSAVECHANGES); try { tmp.remove(); } catch (e) {} }
} catch (e) { return toJSON({ ok: false, error: String(e), line: e.line }); } })();

// Fills canvas areas the background picture does not cover. Generative Fill first, Content-Aware Fill if it fails.
function fillGaps(doc, base, notes) {
  var ext = base.duplicate(); ext.move(base, ElementPlacement.PLACEBEFORE); ext.rasterize(RasterizeType.ENTIRELAYER); ext.name = "Background extended"; doc.activeLayer = ext;
  var r = new ActionReference(); r.putProperty(C("Chnl"), C("fsel")); var d = new ActionDescriptor(); d.putReference(C("null"), r);
  var r2 = new ActionReference(); r2.putEnumerated(C("Chnl"), C("Chnl"), C("Trsp")); d.putReference(C("T   "), r2); executeAction(C("setd"), d, DialogModes.NO);
  doc.selection.invert(); var has = true; try { doc.selection.bounds; } catch (e) { has = false; }
  if (!has) { ext.remove(); return "none"; }
  // a wide gap invites Generative Fill to repeat the subject: stretch the photo's own edge instead (adds nothing new)
  var pb = bnds(ext), cw = px(doc.width), chh = px(doc.height), pw = pb[2] - pb[0], ph = pb[3] - pb[1];
  var gl = pb[0], gr = cw - pb[2], gt = pb[1], gb = chh - pb[3];
  if (Math.max(gl, gr) > 0.5 * pw || Math.max(gt, gb) > 0.5 * ph) { doc.selection.deselect(); stretchEdges(doc, ext, pb, cw, chh); return "stretch"; }
  doc.selection.expand(UnitValue(4, "px"));
  var hid = []; (function hide(c) { for (var i = 0; i < c.layers.length; i++) { var x = c.layers[i]; if (x.typename == "LayerSet") hide(x); else if (x != ext && x != base && x.visible) { hid.push(x); x.visible = false; } } })(doc);
  doc.activeLayer = ext; var how = "none", before = doc.artLayers.length + doc.layerSets.length;
  try { genFill(); if (doc.activeLayer != ext || (doc.artLayers.length + doc.layerSets.length) > before) how = "generative"; else notes.push("generative fill made no layer"); }
  catch (e) { notes.push("generative fill failed: " + e); }
  if (how == "none") { doc.activeLayer = ext;
    var f = new ActionDescriptor(); f.putEnumerated(C("Usng"), C("FlCn"), S("contentAware")); f.putBoolean(S("contentAwareColorAdaptationFill"), true);
    f.putUnitDouble(C("Opct"), C("#Prc"), 100); f.putEnumerated(C("Md  "), C("BlnM"), C("Nrml")); executeAction(C("Fl  "), f, DialogModes.NO); how = "content-aware"; }
  try { doc.selection.deselect(); } catch (e) {}
  for (var i = 0; i < hid.length; i++) hid[i].visible = true;
  return how;
}
function genFill() {
  var desc = new ActionDescriptor(), ref = new ActionReference(); ref.putEnumerated(S("document"), S("ordinal"), S("targetEnum")); desc.putReference(S("null"), ref);
  desc.putString(S("prompt"), "plain empty background, same as the edges"); desc.putString(S("serviceID"), "clio"); desc.putEnumerated(S("workflowType"), S("genWorkflow"), S("in_painting"));
  var d2 = new ActionDescriptor(), d3 = new ActionDescriptor(); d3.putString(S("gi_PROMPT"), "plain empty background, same as the edges"); d3.putString(S("gi_MODE"), "ginp"); d3.putInteger(S("gi_SEED"), -1); d3.putInteger(S("gi_NUM_STEPS"), -1);
  d3.putInteger(S("gi_GUIDANCE"), 6); d3.putInteger(S("gi_SIMILARITY"), 0); d3.putBoolean(S("gi_CROP"), false); d3.putBoolean(S("gi_DILATE"), false); d3.putInteger(S("gi_CONTENT_PRESERVE"), 0); d3.putBoolean(S("gi_ENABLE_PROMPT_FILTER"), true);
  d2.putObject(S("clio"), S("clio"), d3); desc.putObject(S("serviceOptionsList"), S("target"), d2);
  executeAction(S("syntheticFill"), desc, DialogModes.NO);
}

// Artboards clip and ignore canvas changes: turn top-level artboards into plain layers.
function unArtboard(doc) {
  for (var i = doc.layers.length - 1; i >= 0; i--) { var l = doc.layers[i];
    if (l.typename != "LayerSet") continue; doc.activeLayer = l;
    var ref = new ActionReference(); ref.putEnumerated(C("Lyr "), C("Ordn"), C("Trgt")); var d = executeActionGet(ref);
    if (d.hasKey(S("artboardEnabled")) && d.getBoolean(S("artboardEnabled"))) {
      var u = new ActionDescriptor(), r = new ActionReference(); r.putEnumerated(C("Lyr "), C("Ordn"), C("Trgt")); u.putReference(C("null"), r);
      executeAction(S("ungroupLayersEvent"), u, DialogModes.NO);
    }
  }
}

// Rasterizes a smart object and keeps only the pixels inside the canvas (what the master shows).
function hasUserMask(l) { var r = new ActionReference(); r.putIdentifier(C("Lyr "), l.id); var d = executeActionGet(r), k = S("hasUserMask"); return d.hasKey(k) && d.getBoolean(k); }
function clipToCanvas(doc, l) {
  try {
    doc.activeLayer = l; if (kindOf(l) == "smartobject") l.rasterize(RasterizeType.ENTIRELAYER);
    // apply the layer mask first: what the master's mask hides must stay hidden
    if (hasUserMask(l)) { var md = new ActionDescriptor(), mr = new ActionReference(); mr.putEnumerated(C("Chnl"), C("Chnl"), C("Msk ")); md.putReference(C("null"), mr); md.putBoolean(C("Aply"), true); executeAction(C("Dlt "), md, DialogModes.NO); }
    var name = l.name; doc.selection.selectAll(); executeAction(C("CpTL"), undefined, DialogModes.NO);
    var n = doc.activeLayer; doc.selection.deselect(); if (n != l) { n.name = name; l.remove(); return n; }
  } catch (e) { try { doc.selection.deselect(); } catch (e2) {} }
  return l;
}

// Fills gaps by stretching a 2 px strip from each photo edge outwards (left/right first, then top/bottom over the full width).
function stretchEdges(doc, ext, b, cw, ch) {
  function strip(x1, y1, x2, y2) { doc.activeLayer = ext; doc.selection.select([[x1, y1], [x2, y1], [x2, y2], [x1, y2]]); executeAction(C("CpTL"), undefined, DialogModes.NO); doc.selection.deselect(); return doc.activeLayer; }
  function grow(l, sx, sy, anchor) { l.resize(sx * 100, sy * 100, anchor); }
  function mergeDown(l) { try { l.merge(); } catch (e) {} doc.activeLayer = ext; }
  var t = Math.max(0, Math.round(b[1])), bt = Math.min(ch, Math.round(b[3]));
  if (b[0] > 0) { var s1 = strip(b[0], t, b[0] + 2, bt); grow(s1, (b[0] + 2) / 2, 1, AnchorPosition.MIDDLERIGHT); var q = bnds(s1); s1.translate(UnitValue(-q[0], "px"), UnitValue(0, "px")); mergeDown(s1); }
  if (b[2] < cw) { var s2 = strip(b[2] - 2, t, b[2], bt); grow(s2, (cw - b[2] + 2) / 2, 1, AnchorPosition.MIDDLELEFT); var q2 = bnds(s2); s2.translate(UnitValue(cw - q2[2], "px"), UnitValue(0, "px")); mergeDown(s2); }
  if (b[1] > 0) { var s3 = strip(0, b[1], cw, b[1] + 2); grow(s3, 1, (b[1] + 2) / 2, AnchorPosition.BOTTOMCENTER); var q3 = bnds(s3); s3.translate(UnitValue(0, "px"), UnitValue(-q3[1], "px")); mergeDown(s3); }
  if (b[3] < ch) { var s4 = strip(0, b[3] - 2, cw, b[3]); grow(s4, 1, (ch - b[3] + 2) / 2, AnchorPosition.TOPCENTER); var q4 = bnds(s4); s4.translate(UnitValue(0, "px"), UnitValue(ch - q4[3], "px")); mergeDown(s4); }
}
