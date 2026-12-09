// Small pictures of the master's units for the panel's edit screen, cut exactly as the master shows them
// (inside the canvas, masks applied, nothing the master hides). PARAMS: {psd, ids:[unit ids], outDir, max}
// Returns {ok, thumbs:{id: png path}}.
(function () { try {
  app.displayDialogs = DialogModes.NO; app.preferences.rulerUnits = Units.PIXELS;
  var P = PARAMS, max = P.max || 160, out = {}, o = openPsd(P.psd), src = o.doc;
  var d = src.duplicate("psdadapt-thumbs", false); app.activeDocument = d;
  var W = px(d.width), H = px(d.height), byId = {}, all = [];
  (function idx(c) { for (var i = 0; i < c.layers.length; i++) { var l = c.layers[i]; byId[l.id] = l; all.push(l); if (l.typename == "LayerSet") idx(l); } })(d);
  var vis = []; for (var i = 0; i < all.length; i++) vis.push(all[i].visible);
  for (var k = 0; k < P.ids.length; k++) {
    var u = byId[P.ids[k]], t = null; if (!u) continue;
    try {
      // show only this unit (and the groups that hold it)
      for (var i = 0; i < all.length; i++) if (all[i].typename != "LayerSet") all[i].visible = false;
      (function on(l) { l.visible = true; if (l.typename == "LayerSet") for (var i = 0; i < l.layers.length; i++) if (vis[indexOf(l.layers[i])]) on(l.layers[i]); })(u);
      for (var p = u.parent; p && p.typename == "LayerSet"; p = p.parent) p.visible = true;
      var b = bnds(u), x0 = Math.max(0, Math.round(b[0])), y0 = Math.max(0, Math.round(b[1])), x1 = Math.min(W, Math.round(b[2])), y1 = Math.min(H, Math.round(b[3]));
      if (x1 - x0 < 2 || y1 - y0 < 2) continue;
      // a merged copy of what is visible (this unit only), cropped to it: no clipboard involved
      var t = d.duplicate("thumb", true); app.activeDocument = t;
      t.crop([UnitValue(x0, "px"), UnitValue(y0, "px"), UnitValue(x1, "px"), UnitValue(y1, "px")]);
      var s = Math.min(1, max / Math.max(x1 - x0, y1 - y0));
      if (s < 1) t.resizeImage(UnitValue(Math.max(1, Math.round((x1 - x0) * s)), "px"), UnitValue(Math.max(1, Math.round((y1 - y0) * s)), "px"), 72, ResampleMethod.BICUBIC);
      var f = new File(P.outDir + "/thumb-" + u.id + ".png"); t.saveAs(f, new PNGSaveOptions(), true, Extension.LOWERCASE); t.close(SaveOptions.DONOTSAVECHANGES);
      out[u.id] = f.fsName; app.activeDocument = d;
    } catch (e) { try { if (t && t != d) t.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {} try { app.activeDocument = d; } catch (e3) {} }
  }
  d.close(SaveOptions.DONOTSAVECHANGES); if (o.opened) src.close(SaveOptions.DONOTSAVECHANGES);
  return toJSON({ ok: true, thumbs: out });
  function indexOf(l) { for (var i = 0; i < all.length; i++) if (all[i] == l) return i; return -1; }
} catch (e) { return toJSON({ ok: false, error: String(e), line: e.line }); } })();
