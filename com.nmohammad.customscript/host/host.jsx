/**
 * Custom Script CEP Extension - After Effects ExtendScript Backend (ES3 safe)
 * Shares persistent AppData library at:
 *   %APPDATA%/Adobe/After Effects/17.6/Scripts/CustomScript_Library/scripts_manifest.json
 */
(function () {
    "use strict";

    var GROUP_COLORS = [8, 11, 9, 10, 14, 2, 6, 4, 7, 13, 3, 12];
    var COLOR_NAMES = {
        1: "Red", 2: "Yellow", 3: "Aqua", 4: "Pink", 5: "Lavender", 6: "Peach",
        7: "Sea Foam", 8: "Blue", 9: "Green", 10: "Purple", 11: "Orange", 12: "Brown",
        13: "Fuchsia", 14: "Cyan", 15: "Sandstone", 16: "Dark Green"
    };

    var SETTINGS_SEC = "NMohammadCustomScriptPanel";
    var SIG_SEC = "NMohammadSignatureBlock";

    // ---------- ES3 JSON Serializer & Safe Parser ----------

    function jsonEscape(str) {
        return String(str)
            .replace(/\\/g, "\\\\")
            .replace(/\"/g, "\\\"")
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n")
            .replace(/\t/g, "\\t");
    }

    function toJSON(val) {
        if (val === null || typeof val === "undefined") return "null";
        var t = typeof val;
        if (t === "number") return isFinite(val) ? String(val) : "null";
        if (t === "boolean") return val ? "true" : "false";
        if (t === "string") return '"' + jsonEscape(val) + '"';
        if (val instanceof Array) {
            var a = [];
            for (var i = 0; i < val.length; i++) {
                a.push(toJSON(val[i]));
            }
            return "[" + a.join(",") + "]";
        }
        if (t === "object") {
            var props = [];
            for (var k in val) {
                if (val.hasOwnProperty(k) && typeof val[k] !== "function" && typeof val[k] !== "undefined") {
                    props.push('"' + jsonEscape(k) + '":' + toJSON(val[k]));
                }
            }
            return "{" + props.join(",") + "}";
        }
        return "null";
    }

    function parseJsonSafe(raw) {
        if (!raw) return null;
        try {
            if (typeof JSON !== "undefined" && JSON.parse) {
                return JSON.parse(raw);
            }
            return eval("(" + raw + ")");
        } catch (e) {
            return null;
        }
    }

    // ---------- System Font Catalog (Adobe CoolType Cache) ----------

    function getFontCatalogData() {
        if ($.global.__CSFontCatalog && $.global.__CSFontCatalog.families && $.global.__CSFontCatalog.families.length > 0) {
            return $.global.__CSFontCatalog;
        }

        var famMap = {};
        var famList = [];
        var psLookup = {};

        function addFontEntry(fam, sty, ps) {
            if (!fam || !ps) return;
            if (!famMap[fam]) {
                famMap[fam] = { family: fam, styles: [], seenPs: {} };
                famList.push(famMap[fam]);
            }
            if (!famMap[fam].seenPs[ps]) {
                famMap[fam].seenPs[ps] = true;
                famMap[fam].styles.push({ style: sty || "Regular", ps: ps });
            }
            if (!psLookup[ps]) {
                psLookup[ps] = { family: fam, style: sty || "Regular", ps: ps };
            }
            var lowPs = ps.toLowerCase();
            if (!psLookup[lowPs]) {
                psLookup[lowPs] = { family: fam, style: sty || "Regular", ps: ps };
            }
        }

        function parseLstFile(fileObj) {
            if (!fileObj || !fileObj.exists) return false;
            try {
                fileObj.encoding = "UTF-8";
                fileObj.open("r");
                var raw = fileObj.read();
                fileObj.close();
                var blocks = raw.split("%BeginFont");
                for (var i = 1; i < blocks.length; i++) {
                    var b = blocks[i];
                    var mFn = b.match(/^FontName:([^\r\n]+)/m);
                    var mFm = b.match(/^FamilyName:([^\r\n]+)/m);
                    var mSt = b.match(/^StyleName:([^\r\n]+)/m);
                    if (mFn && mFm) {
                        addFontEntry(mFm[1], mSt ? mSt[1] : "Regular", mFn[1]);
                    }
                }
                return famList.length > 0;
            } catch (e) {
                return false;
            }
        }

        var loaded = false;
        try {
            var localApp = $.getenv("LOCALAPPDATA") || "";
            if (localApp) {
                var tsFolder = new Folder(localApp + "/Adobe/TypeSupport");
                if (tsFolder.exists) {
                    var lstFiles = tsFolder.getFiles("AdobeFnt*.lst");
                    for (var fIdx = 0; fIdx < lstFiles.length; fIdx++) {
                        if (parseLstFile(lstFiles[fIdx])) {
                            loaded = true;
                            break;
                        }
                    }
                }
            }
        } catch (e1) {}

        if (!loaded || famList.length === 0) {
            addFontEntry("Segoe UI", "Light", "SegoeUI-Light");
            addFontEntry("Segoe UI", "Regular", "SegoeUI");
            addFontEntry("Segoe UI", "Semibold", "SegoeUI-Semibold");
            addFontEntry("Segoe UI", "Bold", "SegoeUI-Bold");
            addFontEntry("Bahnschrift", "Regular", "Bahnschrift");
            addFontEntry("Arial", "Regular", "ArialMT");
            addFontEntry("Arial", "Bold", "Arial-BoldMT");
            addFontEntry("Calibri", "Light", "Calibri-Light");
            addFontEntry("Calibri", "Regular", "Calibri");
            addFontEntry("Calibri", "Bold", "Calibri-Bold");
        }

        famList.sort(function (a, b) {
            var al = a.family.toLowerCase();
            var bl = b.family.toLowerCase();
            return al < bl ? -1 : (al > bl ? 1 : 0);
        });

        var cleanFamilies = [];
        for (var c = 0; c < famList.length; c++) {
            cleanFamilies.push({ family: famList[c].family, styles: famList[c].styles });
        }

        $.global.__CSFontCatalog = { families: cleanFamilies, psLookup: psLookup };
        return $.global.__CSFontCatalog;
    }

    function resolveFontMeta(textDoc) {
        var ps = textDoc.font || "SegoeUI";
        var cat = getFontCatalogData();
        var hit = cat.psLookup[ps] || cat.psLookup[String(ps).toLowerCase()];
        if (hit) {
            return { fontPS: ps, fontFamily: hit.family, fontStyle: hit.style };
        }
        var fam = "";
        var sty = "";
        try { fam = textDoc.fontFamily || ""; } catch (e1) {}
        try { sty = textDoc.fontStyle || ""; } catch (e2) {}
        return {
            fontPS: ps,
            fontFamily: fam || ps,
            fontStyle: sty || "Regular"
        };
    }

    // ---------- AppData Library Persistence ----------

    function getLibraryFolder() {
        var baseScripts = null;
        try {
            var ad = $.getenv("APPDATA");
            if (ad) {
                var cand = new Folder(ad + "/Adobe/After Effects/17.6/Scripts");
                if (!cand.exists) cand.create();
                if (cand.exists) baseScripts = cand;
            }
        } catch (e) {}
        if (!baseScripts) baseScripts = Folder.userData;
        var lib = new Folder(baseScripts.fsName + "/CustomScript_Library");
        if (!lib.exists) {
            try { lib.create(); } catch (e2) {}
        }
        return lib;
    }

    function getManifestFile() {
        return new File(getLibraryFolder().fsName + "/scripts_manifest.json");
    }

    function loadManifest() {
        var f = getManifestFile();
        if (!f.exists) return [];
        try {
            f.encoding = "UTF-8";
            f.open("r");
            var txt = f.read();
            f.close();
            var arr = parseJsonSafe(txt);
            if (!(arr instanceof Array)) return [];
            var libPath = getLibraryFolder().fsName;
            var valid = [];
            for (var i = 0; i < arr.length; i++) {
                var item = arr[i];
                var lf = new File(libPath + "/" + item.fileName);
                if (lf.exists) {
                    item.libPath = lf.fsName;
                    valid.push(item);
                }
            }
            return valid;
        } catch (e) {
            return [];
        }
    }

    function saveManifest(arr) {
        var f = getManifestFile();
        try {
            f.encoding = "UTF-8";
            f.open("w");
            f.write(toJSON(arr));
            f.close();
        } catch (e) {}
    }

    function copyScriptToLibrary(srcFile, existingList) {
        var lib = getLibraryFolder();
        var base = srcFile.displayName.replace(/\.(jsx|jsxbin)$/i, "");
        var extMatch = srcFile.displayName.match(/\.(jsx|jsxbin)$/i);
        var ext = extMatch ? extMatch[0] : ".jsx";
        var safeBase = base.replace(/[^a-zA-Z0-9_\- ]/g, "_");
        var fileName = safeBase + ext;

        var counter = 2;
        while ((new File(lib.fsName + "/" + fileName)).exists) {
            fileName = safeBase + "_" + counter + ext;
            counter++;
        }

        var dest = new File(lib.fsName + "/" + fileName);
        if (!srcFile.copy(dest)) return null;

        var entry = {
            id: "scr_" + (new Date().getTime()) + "_" + Math.floor(Math.random() * 1000),
            name: base,
            fileName: fileName,
            libPath: dest.fsName,
            sourcePath: srcFile.fsName
        };
        existingList.push(entry);
        saveManifest(existingList);
        return entry;
    }

    // ---------- AE Helpers ----------

    function saveSettingSafe(sec, key, val) {
        try { app.settings.saveSetting(sec, key, String(val)); } catch (e) {}
    }

    function getSettingSafe(sec, key, fallback) {
        try {
            if (app.settings.haveSetting(sec, key)) return app.settings.getSetting(sec, key);
        } catch (e) {}
        return fallback;
    }

    function getActiveComp() {
        if (!app.project || !(app.project.activeItem instanceof CompItem)) return null;
        return app.project.activeItem;
    }

    function round2(n) { return Math.round(n * 100) / 100; }
    function round1(n) { return Math.round(n * 10) / 10; }
    function pad2(n) { return (n < 10 ? "0" : "") + n; }

    function applyFontSafely(textDoc, fontPS) {
        var cands = [fontPS, "SegoeUI-Semibold", "SegoeUI", "ArialMT"];
        for (var i = 0; i < cands.length; i++) {
            if (!cands[i]) continue;
            try {
                textDoc.font = cands[i];
                if (textDoc.font === cands[i]) return cands[i];
            } catch (e) {}
        }
        return textDoc.font;
    }

    function clearKeys(prop) {
        while (prop.numKeys > 0) prop.removeKey(1);
    }

    // ---------- Comp Group & Animation Tagging ----------

    function parseGroupTag(comment) {
        var m = String(comment || "").match(/\[CS_GRP:([^|\]]+)\|([^|\]]+)\|([^|\]]+)\|(\d+)\]/);
        if (!m) return null;
        return {
            id: m[1],
            kind: m[2],
            scriptName: m[3],
            colorIdx: parseInt(m[4], 10) || 8
        };
    }

    function parseAnimTag(comment) {
        var m = String(comment || "").match(/\[CS_ANIM:([^|\]]+)\|([^\]]+)\]/);
        if (!m) return null;
        return {
            animType: m[1],
            animParam: m[2]
        };
    }

    function makeGroupTag(id, kind, scriptName, colorIdx) {
        var cleanName = String(scriptName || "Script").replace(/[\|\[\]]/g, "_");
        return "[CS_GRP:" + id + "|" + kind + "|" + cleanName + "|" + colorIdx + "]";
    }

    function makeAnimTag(animType, animParam) {
        return "[CS_ANIM:" + (animType || "slide_up") + "|" + (animParam != null ? animParam : "10") + "]";
    }

    function buildCombinedComment(grpTag, animTag, oldComment) {
        var rest = String(oldComment || "")
            .replace(/\[CS_GRP:[^\]]*\]/g, "")
            .replace(/\[CS_ANIM:[^\]]*\]/g, "")
            .replace(/^\s+|\s+$/g, "");
        var parts = [];
        if (grpTag) parts.push(grpTag);
        if (animTag) parts.push(animTag);
        if (rest) parts.push(rest);
        return parts.join(" ");
    }

    function scanCompGroups(comp) {
        if (!comp) return [];
        var map = {};
        var ordered = [];
        var legacySig = [];

        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            var tag = parseGroupTag(lyr.comment);
            if (tag) {
                if (!map[tag.id]) {
                    map[tag.id] = {
                        id: tag.id,
                        kind: tag.kind,
                        scriptName: tag.scriptName,
                        colorIdx: tag.colorIdx,
                        layers: []
                    };
                    ordered.push(map[tag.id]);
                }
                map[tag.id].layers.push(lyr);
            } else if ((lyr instanceof TextLayer) && /^Sig_\d+/.test(lyr.name)) {
                legacySig.push(lyr);
            }
        }

        if (legacySig.length > 0) {
            legacySig.sort(function (a, b) {
                var ma = a.name.match(/^Sig_(\d+)/);
                var mb = b.name.match(/^Sig_(\d+)/);
                return (ma ? parseInt(ma[1], 10) : a.index) - (mb ? parseInt(mb[1], 10) : b.index);
            });
            ordered.unshift({
                id: "legacy_sig",
                kind: "SIG",
                scriptName: "N. Mohammad Signature Block",
                colorIdx: legacySig[0].label || GROUP_COLORS[0],
                layers: legacySig
            });
        }

        return ordered;
    }

    function pickNextGroupColor(groups) {
        var used = {};
        for (var i = 0; i < groups.length; i++) {
            used[groups[i].colorIdx] = true;
        }
        for (var c = 0; c < GROUP_COLORS.length; c++) {
            if (!used[GROUP_COLORS[c]]) return GROUP_COLORS[c];
        }
        return GROUP_COLORS[groups.length % GROUP_COLORS.length];
    }

    function nextGroupId(groups, comp) {
        var maxN = 0;
        for (var i = 0; i < groups.length; i++) {
            var m = groups[i].id.match(/^grp_(\d+)$/);
            if (m) {
                var n = parseInt(m[1], 10);
                if (n > maxN) maxN = n;
            }
        }
        if (comp) {
            for (var j = 1; j <= comp.numLayers; j++) {
                var lm = String(comp.layer(j).name).match(/^grp_(\d+)_/);
                if (lm) {
                    var ln = parseInt(lm[1], 10);
                    if (ln > maxN) maxN = ln;
                }
            }
        }
        return "grp_" + (maxN + 1);
    }

    function extractSigFromLayers(comp, layers) {
        if (!comp || !layers || layers.length === 0) return null;
        var normDiv = (comp.height / 1024.0) || 1.0;
        var lines = [];
        var startSec = null, animDur = null, stagger = null, animParam = null;
        var animType = null;
        var leftX = null, topY = null, lineGap = null;
        var firstRestY = null, secondRestY = null, secondStart = null;

        var firstAnimTag = parseAnimTag(layers[0].comment);
        if (firstAnimTag) {
            animType = firstAnimTag.animType;
            animParam = firstAnimTag.animParam;
        }

        for (var i = 0; i < layers.length; i++) {
            var lyr = layers[i];
            if (!(lyr instanceof TextLayer)) continue;
            var textDoc = lyr.property("ADBE Text Properties").property("ADBE Text Document").value;
            var sz = round1(textDoc.fontSize / normDiv);
            var fm = resolveFontMeta(textDoc);
            lines.push({
                text: textDoc.text,
                size: String(sz),
                fontPS: fm.fontPS,
                fontFamily: fm.fontFamily,
                fontStyle: fm.fontStyle
            });

            var tr = lyr.property("ADBE Transform Group");
            var pos = tr.property("ADBE Position");
            var scl = tr.property("ADBE Scale");
            var op = tr.property("ADBE Opacity");

            if (i === 0) {
                if (pos.numKeys >= 2) {
                    var p0 = pos.keyValue(1);
                    var p1 = pos.keyValue(2);
                    startSec = round2(pos.keyTime(1));
                    animDur = round2(pos.keyTime(2) - pos.keyTime(1));
                    leftX = round2((p1[0] / comp.width) * 100.0);
                    topY = round2((p1[1] / comp.height) * 100.0);
                    firstRestY = p1[1];
                    if (!animType) {
                        if (Math.abs(p1[0] - p0[0]) > 1 && Math.abs(p0[1] - p1[1]) < 1) {
                            animType = "slide_left";
                            animParam = String(round1((p1[0] - p0[0]) / normDiv));
                        } else {
                            animType = "slide_up";
                            animParam = String(round1((p0[1] - p1[1]) / normDiv));
                        }
                    }
                } else if (scl.numKeys >= 2) {
                    var pvS = pos.value;
                    leftX = round2((pvS[0] / comp.width) * 100.0);
                    topY = round2((pvS[1] / comp.height) * 100.0);
                    firstRestY = pvS[1];
                    startSec = round2(scl.keyTime(1));
                    animDur = round2(scl.keyTime(2) - scl.keyTime(1));
                    if (!animType) {
                        animType = "scale_in";
                        animParam = String(round1(scl.keyValue(1)[0]));
                    }
                } else {
                    var pv = pos.value;
                    leftX = round2((pv[0] / comp.width) * 100.0);
                    topY = round2((pv[1] / comp.height) * 100.0);
                    firstRestY = pv[1];
                    if (op.numKeys >= 2) {
                        startSec = round2(op.keyTime(1));
                        animDur = round2(op.keyTime(2) - op.keyTime(1));
                    }
                    if (!animType) {
                        animType = "fade";
                        animParam = "0";
                    }
                }
            } else if (i === 1) {
                if (pos.numKeys >= 2) {
                    secondStart = pos.keyTime(1);
                    secondRestY = pos.keyValue(2)[1];
                } else if (scl.numKeys >= 2) {
                    secondStart = scl.keyTime(1);
                    secondRestY = pos.value[1];
                } else {
                    if (op.numKeys >= 2) secondStart = op.keyTime(1);
                    secondRestY = pos.value[1];
                }
                if (firstRestY !== null && secondRestY !== null) lineGap = round1((secondRestY - firstRestY) / normDiv);
                if (startSec !== null && secondStart !== null) stagger = round2(secondStart - startSec);
            }
        }

        if (lines.length === 0) return null;
        return {
            lines: lines,
            animType: animType || "slide_up",
            animParam: (animParam !== null && typeof animParam !== "undefined") ? String(animParam) : "10",
            startSec: startSec,
            animDur: animDur,
            stagger: stagger,
            leftX: leftX,
            topY: topY,
            lineGap: lineGap
        };
    }

    function extractGenericLayersInfo(layers) {
        var list = [];
        for (var i = 0; i < layers.length; i++) {
            var lyr = layers[i];
            var isText = (lyr instanceof TextLayer);
            var txt = "";
            var fsz = "";
            if (isText) {
                var td = lyr.property("ADBE Text Properties").property("ADBE Text Document").value;
                txt = td.text;
                fsz = String(round1(td.fontSize));
            }
            var opProp = lyr.property("ADBE Transform Group").property("ADBE Opacity");
            list.push({
                index: lyr.index,
                name: lyr.name,
                isText: isText,
                text: txt,
                fontSize: fsz,
                inPoint: String(round2(lyr.inPoint)),
                opacity: String(round1(opProp.value)),
                hasOpacityKeys: (opProp.numKeys > 0)
            });
        }
        return list;
    }

    function serializeGroup(comp, grp, idxNum) {
        var cname = COLOR_NAMES[grp.colorIdx] || ("Color " + grp.colorIdx);
        var tStr = (grp.layers.length > 0) ? (round2(grp.layers[0].inPoint) + "s") : "0s";
        var label = "[" + cname + "] " + idxNum + ". " + grp.scriptName + " (" + grp.layers.length + "L @" + tStr + ")";

        var sig = (grp.kind === "SIG") ? extractSigFromLayers(comp, grp.layers) : null;
        var genericLayers = (grp.kind !== "SIG") ? extractGenericLayersInfo(grp.layers) : [];

        return {
            id: grp.id,
            kind: grp.kind,
            scriptName: grp.scriptName,
            colorIdx: grp.colorIdx,
            colorName: cname,
            layerCount: grp.layers.length,
            label: label,
            sig: sig,
            genericLayers: genericLayers
        };
    }

    function getSigDefaults(comp) {
        return {
            leftX: getSettingSafe(SIG_SEC, "leftX", "8.6"),
            topY: getSettingSafe(SIG_SEC, "topY", "78.03"),
            lineGap: getSettingSafe(SIG_SEC, "lineGap", "20"),
            scale: getSettingSafe(SIG_SEC, "scale", "100"),
            animType: "slide_up",
            animParam: "10",
            startSec: comp ? String(round2(comp.time)) : "0",
            animDur: getSettingSafe(SIG_SEC, "animDur", "0.55"),
            stagger: getSettingSafe(SIG_SEC, "stagger", "0.12")
        };
    }

    function buildStatePayload(preferredGroupId, statusMsg) {
        var library = loadManifest();
        var lastIdx = parseInt(getSettingSafe(SETTINGS_SEC, "lastScriptIdx", "0"), 10) || 0;
        if (lastIdx < 0 || lastIdx >= library.length) lastIdx = 0;

        var comp = getActiveComp();
        var rawGroups = comp ? scanCompGroups(comp) : [];
        var groups = [];
        var activeGroupId = null;

        for (var i = 0; i < rawGroups.length; i++) {
            var sg = serializeGroup(comp, rawGroups[i], i + 1);
            groups.push(sg);
            if (preferredGroupId && sg.id === preferredGroupId) {
                activeGroupId = sg.id;
            }
        }
        if (!activeGroupId && groups.length > 0) {
            activeGroupId = groups[0].id;
        }

        return {
            ok: true,
            libraryFolder: getLibraryFolder().fsName,
            library: library,
            lastScriptIdx: lastIdx,
            compName: comp ? comp.name : null,
            ctiSec: comp ? round2(comp.time) : 0,
            groups: groups,
            activeGroupId: activeGroupId,
            sigDefaults: getSigDefaults(comp),
            statusMsg: statusMsg || (comp ? ("Ready (" + groups.length + " group(s) in comp).") : "Ready (no active comp).")
        };
    }

    // ---------- Signature Layer Builder ----------

    function configureTextLayer(layer, spec, cfg) {
        var textProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var textDoc = textProp.value;

        textDoc.text = spec.text;
        textDoc.fontSize = spec.fontSize;
        textDoc.fillColor = spec.color;
        textDoc.applyFill = true;
        textDoc.applyStroke = false;
        textDoc.justification = ParagraphJustification.LEFT_JUSTIFY;
        applyFontSafely(textDoc, spec.fontPS);
        textProp.setValue(textDoc);

        var tr = layer.property("ADBE Transform Group");
        tr.property("ADBE Anchor Point").setValue([0, 0]);

        var t0 = spec.t0;
        var t1 = t0 + spec.dur;
        var easeStart = new KeyframeEase(0, 35);
        var easeEnd = new KeyframeEase(0, 85);

        var pos = tr.property("ADBE Position");
        var scl = tr.property("ADBE Scale");
        var op = tr.property("ADBE Opacity");

        clearKeys(pos);
        clearKeys(scl);
        clearKeys(op);

        scl.setValue([100, 100]);

        if (cfg.animType === "slide_left") {
            var dx = cfg.animParamPx * cfg.scaleMult;
            pos.setValueAtTime(t0, [spec.x - dx, spec.y]);
            pos.setValueAtTime(t1, [spec.x, spec.y]);
            pos.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            pos.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
            pos.setSpatialTangentsAtKey(1, [0, 0, 0], [0, 0, 0]);
            pos.setSpatialTangentsAtKey(2, [0, 0, 0], [0, 0, 0]);

            op.setValueAtTime(t0, 0);
            op.setValueAtTime(t0 + spec.dur * 0.78, 100);
            op.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            op.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
        } else if (cfg.animType === "scale_in") {
            var stScale = Math.max(5, Math.min(200, cfg.animParamPx));
            pos.setValue([spec.x, spec.y]);
            scl.setValueAtTime(t0, [stScale, stScale]);
            scl.setValueAtTime(t1, [100, 100]);
            scl.setTemporalEaseAtKey(1, [easeStart, easeStart, easeStart], [easeStart, easeStart, easeStart]);
            scl.setTemporalEaseAtKey(2, [easeEnd, easeEnd, easeEnd], [easeEnd, easeEnd, easeEnd]);

            op.setValueAtTime(t0, 0);
            op.setValueAtTime(t0 + spec.dur * 0.65, 100);
            op.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            op.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
        } else if (cfg.animType === "fade") {
            pos.setValue([spec.x, spec.y]);
            op.setValueAtTime(t0, 0);
            op.setValueAtTime(t1, 100);
            op.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            op.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
        } else {
            var dy = cfg.animParamPx * cfg.scaleMult;
            pos.setValueAtTime(t0, [spec.x, spec.y + dy]);
            pos.setValueAtTime(t1, [spec.x, spec.y]);
            pos.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            pos.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
            pos.setSpatialTangentsAtKey(1, [0, 0, 0], [0, 0, 0]);
            pos.setSpatialTangentsAtKey(2, [0, 0, 0], [0, 0, 0]);

            op.setValueAtTime(t0, 0);
            op.setValueAtTime(t0 + spec.dur * 0.78, 100);
            op.setTemporalEaseAtKey(1, [easeStart], [easeStart]);
            op.setTemporalEaseAtKey(2, [easeEnd], [easeEnd]);
        }
    }

    function normalizeCfg(raw) {
        return {
            lines: raw.lines || [],
            leftXFrac: (parseFloat(raw.leftX) || 8.6) / 100.0,
            topYFrac: (parseFloat(raw.topY) || 78.03) / 100.0,
            lineGapPx: parseFloat(raw.lineGap) || 20.0,
            masterScalePct: parseFloat(raw.scale) || 100.0,
            animType: raw.animType || "slide_up",
            animParamPx: (raw.animParam !== null && typeof raw.animParam !== "undefined" && !isNaN(parseFloat(raw.animParam))) ? parseFloat(raw.animParam) : 10.0,
            startSec: parseFloat(raw.startSec) || 0.0,
            animDurSec: parseFloat(raw.animDur) || 0.55,
            staggerSec: parseFloat(raw.stagger) || 0.12
        };
    }

    function buildSpecs(comp, cfg, grpPrefix) {
        var scaleMult = (comp.height / 1024.0) * (cfg.masterScalePct / 100.0);
        cfg.scaleMult = scaleMult;
        var leftX = comp.width * cfg.leftXFrac;
        var baseY = comp.height * cfg.topYFrac;
        var specs = [];

        for (var i = 0; i < cfg.lines.length; i++) {
            var ln = cfg.lines[i];
            var sz = parseFloat(ln.size);
            if (isNaN(sz) || sz <= 0) sz = 15.0;
            var color = (i === 0) ? [23 / 255, 23 / 255, 25 / 255] : [28 / 255, 28 / 255, 32 / 255];

            specs.push({
                layerName: grpPrefix + "_L" + pad2(i + 1),
                text: ln.text,
                fontSize: sz * scaleMult,
                color: color,
                fontPS: ln.fontPS || "SegoeUI",
                x: leftX,
                y: baseY + (i * cfg.lineGapPx) * scaleMult,
                t0: cfg.startSec + (i * cfg.staggerSec),
                dur: cfg.animDurSec
            });
        }
        return specs;
    }

    function createSignatureGroupAtCTIInternal(comp, cfg, scriptName) {
        var groups = scanCompGroups(comp);
        var grpId = nextGroupId(groups, comp);
        var colorIdx = pickNextGroupColor(groups);
        var tagStr = makeGroupTag(grpId, "SIG", scriptName, colorIdx);
        var animTag = makeAnimTag(cfg.animType, cfg.animParamPx);
        var fullComment = buildCombinedComment(tagStr, animTag, "");

        cfg.startSec = round2(comp.time);
        var specs = buildSpecs(comp, cfg, grpId);

        app.beginUndoGroup("Create Signature Group (" + grpId + ")");
        try {
            for (var i = specs.length - 1; i >= 0; i--) {
                var s = specs[i];
                var lyr = comp.layers.addText(s.text);
                lyr.name = s.layerName;
                lyr.label = colorIdx;
                lyr.comment = fullComment;
                lyr.inPoint = cfg.startSec;
                lyr.outPoint = comp.duration;
                configureTextLayer(lyr, s, cfg);
            }
        } finally {
            app.endUndoGroup();
        }
        return grpId;
    }

    function updateSignatureGroupInternal(comp, grp, cfg) {
        var colorIdx = grp.colorIdx || GROUP_COLORS[0];
        var grpId = (grp.id === "legacy_sig") ? nextGroupId(scanCompGroups(comp), comp) : grp.id;
        var tagStr = makeGroupTag(grpId, "SIG", grp.scriptName, colorIdx);
        var animTag = makeAnimTag(cfg.animType, cfg.animParamPx);
        var specs = buildSpecs(comp, cfg, grpId);
        var existing = grp.layers;

        app.beginUndoGroup("Update Signature Group (" + grpId + ")");
        try {
            var resultLayers = [];
            for (var i = 0; i < specs.length; i++) {
                var s = specs[i];
                var lyr;
                if (i < existing.length) {
                    lyr = existing[i];
                } else {
                    lyr = comp.layers.addText(s.text);
                    lyr.inPoint = cfg.startSec;
                    lyr.outPoint = comp.duration;
                    if (resultLayers.length > 0) lyr.moveAfter(resultLayers[i - 1]);
                }
                lyr.name = s.layerName;
                lyr.label = colorIdx;
                lyr.comment = buildCombinedComment(tagStr, animTag, lyr.comment);
                lyr.inPoint = cfg.startSec;
                if (lyr.outPoint <= cfg.startSec + cfg.animDurSec) {
                    lyr.outPoint = comp.duration;
                }
                configureTextLayer(lyr, s, cfg);
                resultLayers.push(lyr);
            }
            for (var m = 1; m < resultLayers.length; m++) {
                resultLayers[m].moveAfter(resultLayers[m - 1]);
            }
            for (var r = specs.length; r < existing.length; r++) {
                existing[r].remove();
            }
        } finally {
            app.endUndoGroup();
        }
        return grpId;
    }

    // ---------- Comp Snapshot for External Scripts ----------

    function snapshotCompLayerIds(comp) {
        var ids = {};
        if (!comp) return ids;
        for (var i = 1; i <= comp.numLayers; i++) {
            ids[comp.layer(i).id] = true;
        }
        return ids;
    }

    function collectNewLayers(comp, beforeIds) {
        var added = [];
        if (!comp) return added;
        for (var i = 1; i <= comp.numLayers; i++) {
            var lyr = comp.layer(i);
            if (!beforeIds[lyr.id]) added.push(lyr);
        }
        return added;
    }

    function tagExternalLayersAsGroup(comp, layers, scriptName) {
        if (!comp || !layers || layers.length === 0) return null;
        var groups = scanCompGroups(comp);
        var grpId = nextGroupId(groups, comp);
        var colorIdx = pickNextGroupColor(groups);

        var allText = true;
        for (var i = 0; i < layers.length; i++) {
            if (!(layers[i] instanceof TextLayer)) { allText = false; break; }
        }
        var kind = allText ? "SIG" : "GEN";
        var tagStr = makeGroupTag(grpId, kind, scriptName, colorIdx);

        app.beginUndoGroup("Tag Script Group (" + grpId + ")");
        try {
            for (var j = 0; j < layers.length; j++) {
                var animObj = parseAnimTag(layers[j].comment);
                var animTag = animObj ? makeAnimTag(animObj.animType, animObj.animParam) : null;
                layers[j].label = colorIdx;
                layers[j].comment = buildCombinedComment(tagStr, animTag, layers[j].comment);
            }
        } finally {
            app.endUndoGroup();
        }
        return grpId;
    }

    // ---------- Public API on $.global.__CSPanel ----------

    $.global.__CSPanel = {
        getState: function (preferredGroupId) {
            try {
                return toJSON(buildStatePayload(preferredGroupId || null, null));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        getFontCatalog: function () {
            try {
                var cat = getFontCatalogData();
                return toJSON({ ok: true, families: cat.families });
            } catch (e) {
                return toJSON({ ok: false, error: e.toString(), families: [] });
            }
        },

        saveLastScriptIdx: function (idx) {
            saveSettingSafe(SETTINGS_SEC, "lastScriptIdx", parseInt(idx, 10) || 0);
            return '{"ok":true}';
        },

        addScript: function () {
            try {
                var picked = File.openDialog("Select JSX or JSXBIN script to save in AppData", "*.jsx;*.jsxbin", false);
                if (!picked) return toJSON({ ok: false, cancelled: true });
                var lib = loadManifest();
                var entry = copyScriptToLibrary(picked, lib);
                if (!entry) return toJSON({ ok: false, error: "Could not copy script into AppData folder." });
                var newIdx = lib.length - 1;
                saveSettingSafe(SETTINGS_SEC, "lastScriptIdx", newIdx);
                var payload = buildStatePayload(null, "Saved '" + entry.name + "' to AppData.");
                payload.selectedScriptIdx = newIdx;
                return toJSON(payload);
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        deleteScript: function (entryId) {
            try {
                var lib = loadManifest();
                var target = null;
                for (var i = lib.length - 1; i >= 0; i--) {
                    if (lib[i].id === entryId) {
                        target = lib[i];
                        try {
                            var f = new File(target.libPath || (getLibraryFolder().fsName + "/" + target.fileName));
                            if (f.exists) f.remove();
                        } catch (eRm) {}
                        lib.splice(i, 1);
                    }
                }
                if (!target) return toJSON({ ok: false, error: "Script entry not found." });
                saveManifest(lib);
                saveSettingSafe(SETTINGS_SEC, "lastScriptIdx", 0);
                var payload = buildStatePayload(null, "Deleted '" + target.name + "' from AppData (Comp Groups preserved).");
                payload.selectedScriptIdx = 0;
                return toJSON(payload);
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        runScript: function (idx, preferredGroupId) {
            try {
                var lib = loadManifest();
                var i = parseInt(idx, 10) || 0;
                if (i < 0 || i >= lib.length) return toJSON({ ok: false, error: "No valid script selected." });
                var entry = lib[i];
                var f = new File(entry.libPath);
                if (!f.exists) return toJSON({ ok: false, error: "AppData script missing: " + entry.libPath });

                var comp = getActiveComp();
                var beforeIds = snapshotCompLayerIds(comp);

                $.global.__CustomScriptRunning = true;
                try {
                    $.evalFile(f);
                } finally {
                    $.global.__CustomScriptRunning = false;
                }

                comp = getActiveComp();
                if (comp) {
                    var added = collectNewLayers(comp, beforeIds);
                    if (added.length > 0) {
                        var gid = tagExternalLayersAsGroup(comp, added, entry.name);
                        return toJSON(buildStatePayload(gid, "Added " + gid + " (" + added.length + " layers). Settings loaded."));
                    }
                    return toJSON(buildStatePayload(preferredGroupId || null, "Ran '" + entry.name + "' (no new layers added)."));
                }
                return toJSON(buildStatePayload(null, "Executed '" + entry.name + "'."));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        getCTI: function () {
            var comp = getActiveComp();
            return toJSON({ ok: !!comp, ctiSec: comp ? round2(comp.time) : 0 });
        },

        applySignatureGroup: function (rawJson) {
            try {
                var comp = getActiveComp();
                if (!comp) return toJSON({ ok: false, error: "Please select or open a Composition in After Effects first." });
                var data = parseJsonSafe(rawJson);
                if (!data) return toJSON({ ok: false, error: "Invalid payload." });
                var cfg = normalizeCfg(data);
                var groups = scanCompGroups(comp);
                var targetGrp = null;
                for (var i = 0; i < groups.length; i++) {
                    if (groups[i].id === data.groupId) { targetGrp = groups[i]; break; }
                }
                var gid = targetGrp
                    ? updateSignatureGroupInternal(comp, targetGrp, cfg)
                    : createSignatureGroupAtCTIInternal(comp, cfg, data.scriptName || "Signature Block");
                return toJSON(buildStatePayload(gid, "Updated " + gid + " in '" + comp.name + "'."));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        createSignatureGroupAtCTI: function (rawJson) {
            try {
                var comp = getActiveComp();
                if (!comp) return toJSON({ ok: false, error: "Please select or open a Composition in After Effects first." });
                var data = parseJsonSafe(rawJson);
                if (!data) return toJSON({ ok: false, error: "Invalid payload." });
                var cfg = normalizeCfg(data);
                var gid = createSignatureGroupAtCTIInternal(comp, cfg, data.scriptName || "Signature Block");
                return toJSON(buildStatePayload(gid, "Created " + gid + " at CTI (" + round2(comp.time) + "s)."));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        applyGenericGroup: function (rawJson) {
            try {
                var comp = getActiveComp();
                if (!comp) return toJSON({ ok: false, error: "Please select or open a Composition in After Effects first." });
                var data = parseJsonSafe(rawJson);
                if (!data) return toJSON({ ok: false, error: "Invalid payload." });
                var groups = scanCompGroups(comp);
                var grp = null;
                for (var i = 0; i < groups.length; i++) {
                    if (groups[i].id === data.groupId) { grp = groups[i]; break; }
                }
                if (!grp) return toJSON({ ok: false, error: "Group no longer exists in comp." });

                var edits = data.layers || [];
                app.beginUndoGroup("Update Script Group");
                try {
                    for (var j = 0; j < edits.length && j < grp.layers.length; j++) {
                        var l = grp.layers[j];
                        var ed = edits[j];
                        if ((l instanceof TextLayer) && typeof ed.text === "string") {
                            var tp = l.property("ADBE Text Properties").property("ADBE Text Document");
                            var td = tp.value;
                            td.text = ed.text;
                            var sz = parseFloat(ed.fontSize);
                            if (!isNaN(sz) && sz > 0) td.fontSize = sz;
                            tp.setValue(td);
                        }
                        var newIn = parseFloat(ed.inPoint);
                        if (!isNaN(newIn)) l.inPoint = newIn;
                        var opProp = l.property("ADBE Transform Group").property("ADBE Opacity");
                        var newOp = parseFloat(ed.opacity);
                        if (!isNaN(newOp) && opProp.numKeys === 0) opProp.setValue(newOp);
                    }
                } finally {
                    app.endUndoGroup();
                }
                return toJSON(buildStatePayload(grp.id, "Updated " + grp.layers.length + " layer(s)."));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        },

        deleteCompGroup: function (groupId) {
            try {
                var comp = getActiveComp();
                if (!comp) return toJSON({ ok: false, error: "No active comp." });
                var groups = scanCompGroups(comp);
                var grp = null;
                for (var i = 0; i < groups.length; i++) {
                    if (groups[i].id === groupId) { grp = groups[i]; break; }
                }
                if (!grp) return toJSON({ ok: false, error: "Group not found." });

                app.beginUndoGroup("Delete Script Group");
                try {
                    for (var j = 0; j < grp.layers.length; j++) {
                        try { grp.layers[j].remove(); } catch (eRm) {}
                    }
                } finally {
                    app.endUndoGroup();
                }
                return toJSON(buildStatePayload(null, "Deleted group from comp."));
            } catch (e) {
                return toJSON({ ok: false, error: e.toString() });
            }
        }
    };
})();
