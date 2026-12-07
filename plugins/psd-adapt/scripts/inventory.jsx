// Reads the master PSD: size, the units a layout can move (inside any single wrapper group), and every layer.
// PARAMS: {psd, out, preview}
(function () { try {
  var P = PARAMS;
  app.displayDialogs = DialogModes.NO;
  var o = openPsd(P.psd), doc = o.doc; app.activeDocument = doc;
  function info(l, parent) {
    var u = { id: l.id, name: l.name, kind: kindOf(l), visible: l.visible, bounds: bnds(l), parent: parent };
    if (u.kind == "text") { try { u.text = l.textItem.contents; u.fontSize = px(l.textItem.size); u.font = l.textItem.font; } catch (e) {} }
    if (u.kind == "group") { u.childCount = l.layers.length; }
    return u;
  }
  var all = [];
  function walk(c, parent) { for (var i = 0; i < c.layers.length; i++) { var l = c.layers[i]; all.push(info(l, parent)); if (l.typename == "LayerSet") walk(l, l.id); } }
  walk(doc, null);
  // unwrap: while the level holds exactly one visible group, go inside it
  var level = doc, wrappers = [];
  while (true) {
    var vis = []; for (var i = 0; i < level.layers.length; i++) if (level.layers[i].visible) vis.push(level.layers[i]);
    if (vis.length == 1 && vis[0].typename == "LayerSet") { wrappers.push(vis[0].id); level = vis[0]; } else break;
  }
  var units = []; for (var i = 0; i < level.layers.length; i++) units.push(info(level.layers[i], wrappers.length ? wrappers[wrappers.length - 1] : null));
  var missing = {}, mlist = [];
  for (var i = 0; i < all.length; i++) if (all[i].kind == "text" && all[i].font) { try { app.fonts.getByName(all[i].font); } catch (e) { if (!missing[all[i].font]) { missing[all[i].font] = 1; mlist.push(all[i].font); } } }
  var res = { psd: P.psd, width: px(doc.width), height: px(doc.height), wrappers: wrappers, units: units, layers: all, layerCount: all.length, missingFonts: mlist };
  if (P.preview) {
    var d = doc.duplicate("preview", true); d.flatten();
    var s = Math.min(1, 900 / Math.max(px(d.width), px(d.height)));
    if (s < 1) d.resizeImage(UnitValue(Math.round(px(d.width) * s), "px"), UnitValue(Math.round(px(d.height) * s), "px"), 72, ResampleMethod.BICUBIC);
    d.saveAs(new File(P.preview), new PNGSaveOptions(), true, Extension.LOWERCASE); d.close(SaveOptions.DONOTSAVECHANGES);
    res.preview = P.preview;
  }
  if (o.opened) doc.close(SaveOptions.DONOTSAVECHANGES);
  writeText(P.out, toJSON(res));
  return toJSON({ ok: true, out: P.out, units: units.length, width: res.width, height: res.height, layerCount: all.length, missingFonts: mlist });
} catch (e) { return toJSON({ ok: false, error: String(e), line: e.line }); } })();
