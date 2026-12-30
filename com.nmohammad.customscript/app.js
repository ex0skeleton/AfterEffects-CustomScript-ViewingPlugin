(function () {
    "use strict";

    var csInterface = new CSInterface();

    var ANIM_PRESETS = [
        { key: "slide_up",   label: "Fade + Slide Up (Default)", paramLabel: "Slide Distance (px):", defaultParam: "10", defaultDur: "0.55", defaultStagger: "0.12" },
        { key: "slide_left", label: "Fade + Slide Left",         paramLabel: "Slide X Distance (px):", defaultParam: "30", defaultDur: "0.55", defaultStagger: "0.12" },
        { key: "scale_in",   label: "Pop + Scale In",            paramLabel: "Start Scale (%):",       defaultParam: "85", defaultDur: "0.45", defaultStagger: "0.10" },
        { key: "fade",       label: "Pure Fade",                 paramLabel: null,                     defaultParam: "0",  defaultDur: "0.60", defaultStagger: "0.12" }
    ];

    function getAnimPreset(key) {
        for (var i = 0; i < ANIM_PRESETS.length; i++) {
            if (ANIM_PRESETS[i].key === key) return ANIM_PRESETS[i];
        }
        return ANIM_PRESETS[0];
    }

    var appState = {
        libraryFolder: "",
        library: [],
        lastScriptIdx: 0,
        compName: null,
        ctiSec: 0,
        groups: [],
        activeGroupId: null,
        sigDefaults: {},
        runBtnPendingBlue: false
    };

    var sigDraft = null;
    var fontCatalog = null; // Cached array of { family, styles: [{ style, ps }] }

    var elDdlScript = document.getElementById("ddlScript");
    var elBtnInfo = document.getElementById("btnInfo");
    var elBtnAdd = document.getElementById("btnAddScript");
    var elBtnDel = document.getElementById("btnDelScript");
    var elBtnRun = document.getElementById("btnRunScript");
    var elDdlGroup = document.getElementById("ddlGroup");
    var elBtnRefresh = document.getElementById("btnRefresh");
    var elStickyActions = document.getElementById("stickyActionBar");
    var elScroll = document.getElementById("settingsScroll");
    var elStatus = document.getElementById("statusBar");

    var elModalOverlay = document.getElementById("modalOverlay");
    var elModalTitle = document.getElementById("modalTitle");
    var elModalMessage = document.getElementById("modalMessage");
    var elModalActions = document.getElementById("modalActions");

    // Font Picker Modal elements
    var elFontOverlay = document.getElementById("fontModalOverlay");
    var elFontSearch = document.getElementById("fontSearchInput");
    var elFontCount = document.getElementById("fontFamilyCount");
    var elFontList = document.getElementById("fontFamilyList");
    var elFontWeight = document.getElementById("fontWeightSelect");
    var elBtnFontApply = document.getElementById("btnFontApply");
    var elBtnFontCancel = document.getElementById("btnFontCancel");

    function setStatus(msg) {
        elStatus.textContent = msg || "Ready.";
    }

    function showModal(title, message, buttons) {
        elModalTitle.textContent = title;
        elModalMessage.textContent = message;
        elModalActions.innerHTML = "";
        buttons.forEach(function (b) {
            var btn = document.createElement("button");
            btn.className = "ae-btn";
            btn.textContent = b.label;
            btn.onclick = function () {
                elModalOverlay.classList.add("hidden");
                if (b.onClick) b.onClick();
            };
            elModalActions.appendChild(btn);
        });
        elModalOverlay.classList.remove("hidden");
    }

    function evalHost(expr, cb) {
        csInterface.evalScript(expr, function (raw) {
            var parsed = null;
            try {
                parsed = raw ? JSON.parse(raw) : null;
            } catch (e) {
                parsed = null;
            }
            if (cb) cb(parsed, raw);
        });
    }

    function escStr(s) {
        return JSON.stringify(String(s == null ? "" : s));
    }

    function truncateLabel(str, maxLen) {
        var s = String(str || "");
        return s.length <= maxLen ? s : (s.substring(0, maxLen - 3) + "...");
    }

    function getSelectedGroup() {
        for (var i = 0; i < appState.groups.length; i++) {
            if (appState.groups[i].id === appState.activeGroupId) {
                return appState.groups[i];
            }
        }
        return null;
    }

    // ---------- Font & Weight Picker Card ----------

    function ensureFontCatalog(cb) {
        if (fontCatalog && fontCatalog.length > 0) {
            cb(fontCatalog);
            return;
        }
        setStatus("Loading system fonts...");
        evalHost("$.global.__CSPanel.getFontCatalog()", function (res) {
            if (res && res.ok && res.families) {
                fontCatalog = res.families;
            } else {
                fontCatalog = [
                    { family: "Segoe UI", styles: [{ style: "Light", ps: "SegoeUI-Light" }, { style: "Regular", ps: "SegoeUI" }, { style: "Semibold", ps: "SegoeUI-Semibold" }, { style: "Bold", ps: "SegoeUI-Bold" }] },
                    { family: "Bahnschrift", styles: [{ style: "Regular", ps: "Bahnschrift" }] },
                    { family: "Arial", styles: [{ style: "Regular", ps: "ArialMT" }, { style: "Bold", ps: "Arial-BoldMT" }] }
                ];
            }
            setStatus("Ready.");
            cb(fontCatalog);
        });
    }

    function openFontPickerModal(lineObj, onPicked) {
        ensureFontCatalog(function (families) {
            var selectedFamily = lineObj.fontFamily || "Segoe UI";
            var selectedStyle = lineObj.fontStyle || "Regular";
            var selectedPS = lineObj.fontPS || "SegoeUI";

            elFontSearch.value = "";

            function renderWeights(famObj, preferStyle) {
                elFontWeight.innerHTML = "";
                if (!famObj || !famObj.styles || famObj.styles.length === 0) return;
                var selIdx = 0;
                famObj.styles.forEach(function (st, idx) {
                    var opt = document.createElement("option");
                    opt.value = st.ps;
                    opt.textContent = st.style;
                    elFontWeight.appendChild(opt);
                    if (preferStyle && st.style.toLowerCase() === preferStyle.toLowerCase()) {
                        selIdx = idx;
                    }
                });
                elFontWeight.selectedIndex = selIdx;
                selectedFamily = famObj.family;
                selectedStyle = famObj.styles[selIdx].style;
                selectedPS = famObj.styles[selIdx].ps;
            }

            function renderFamilies(query) {
                var q = String(query || "").toLowerCase();
                elFontList.innerHTML = "";
                var matches = families.filter(function (f) {
                    return !q || f.family.toLowerCase().indexOf(q) >= 0;
                });
                elFontCount.textContent = "Installed fonts (" + matches.length + "):";

                var chosenFamObj = null;
                var chosenEl = null;

                matches.forEach(function (famObj) {
                    var item = document.createElement("div");
                    item.className = "font-fam-item";
                    item.textContent = famObj.family;
                    if (famObj.family.toLowerCase() === selectedFamily.toLowerCase()) {
                        item.classList.add("selected");
                        chosenFamObj = famObj;
                        chosenEl = item;
                    }
                    item.addEventListener("click", function () {
                        var prev = elFontList.querySelector(".font-fam-item.selected");
                        if (prev) prev.classList.remove("selected");
                        item.classList.add("selected");
                        renderWeights(famObj, selectedStyle);
                    });
                    item.addEventListener("dblclick", function () {
                        renderWeights(famObj, selectedStyle);
                        applySelection();
                    });
                    elFontList.appendChild(item);
                });

                if (!chosenFamObj && matches.length > 0) {
                    chosenFamObj = matches[0];
                    chosenEl = elFontList.firstChild;
                    if (chosenEl) chosenEl.classList.add("selected");
                }
                if (chosenFamObj) {
                    renderWeights(chosenFamObj, selectedStyle);
                    if (chosenEl) chosenEl.scrollIntoView({ block: "nearest" });
                } else {
                    elFontWeight.innerHTML = "";
                }
            }

            function applySelection() {
                elFontOverlay.classList.add("hidden");
                if (selectedPS && onPicked) {
                    onPicked({ fontPS: selectedPS, fontFamily: selectedFamily, fontStyle: selectedStyle });
                }
            }

            elFontWeight.onchange = function () {
                var opt = elFontWeight.options[elFontWeight.selectedIndex];
                if (opt) {
                    selectedPS = opt.value;
                    selectedStyle = opt.textContent;
                }
            };

            elFontSearch.oninput = function () {
                renderFamilies(elFontSearch.value);
            };

            elBtnFontApply.onclick = applySelection;
            elBtnFontCancel.onclick = function () {
                elFontOverlay.classList.add("hidden");
            };

            elFontOverlay.classList.remove("hidden");
            renderFamilies("");
            setTimeout(function () { elFontSearch.focus(); }, 30);
        });
    }

    // ---------- Dropdowns & Header ----------

    function updateRunButtonUI() {
        var hasScripts = appState.library.length > 0;
        elBtnDel.disabled = !hasScripts;
        elBtnRun.disabled = !hasScripts;
        if (hasScripts && appState.runBtnPendingBlue) {
            elBtnRun.classList.add("is-pending");
        } else {
            elBtnRun.classList.remove("is-pending");
        }
    }

    function renderScriptDropdown() {
        elDdlScript.innerHTML = "";
        if (appState.library.length === 0) {
            var optEmpty = document.createElement("option");
            optEmpty.textContent = "(No scripts - click + Add Script)";
            optEmpty.value = "";
            elDdlScript.appendChild(optEmpty);
            elDdlScript.disabled = true;
            updateRunButtonUI();
            return;
        }
        elDdlScript.disabled = false;
        appState.library.forEach(function (item, idx) {
            var opt = document.createElement("option");
            opt.value = String(idx);
            opt.textContent = truncateLabel(item.name, 42);
            opt.title = item.name;
            elDdlScript.appendChild(opt);
        });
        var idx = Math.max(0, Math.min(appState.library.length - 1, appState.lastScriptIdx || 0));
        elDdlScript.selectedIndex = idx;
        updateRunButtonUI();
    }

    function renderGroupsDropdown() {
        elDdlGroup.innerHTML = "";
        if (!appState.compName) {
            var optNoComp = document.createElement("option");
            optNoComp.textContent = "(Open a Composition first)";
            elDdlGroup.appendChild(optNoComp);
            elDdlGroup.disabled = true;
            return;
        }
        if (appState.groups.length === 0) {
            var optNone = document.createElement("option");
            optNone.textContent = "(No groups yet in '" + truncateLabel(appState.compName, 20) + "')";
            elDdlGroup.appendChild(optNone);
            elDdlGroup.disabled = true;
            return;
        }
        elDdlGroup.disabled = false;
        var selIdx = 0;
        appState.groups.forEach(function (g, i) {
            var opt = document.createElement("option");
            opt.value = g.id;
            opt.textContent = g.label;
            elDdlGroup.appendChild(opt);
            if (g.id === appState.activeGroupId) selIdx = i;
        });
        elDdlGroup.selectedIndex = selIdx;
        appState.activeGroupId = appState.groups[selIdx].id;
    }

    // ---------- Signature Editor ----------

    function makeSignatureDraft(grp) {
        var loaded = grp && grp.sig ? grp.sig : null;
        var d = appState.sigDefaults || {};
        var lines = (loaded && loaded.lines && loaded.lines.length > 0)
            ? loaded.lines.map(function (ln) {
                return {
                    text: ln.text,
                    size: String(ln.size),
                    fontPS: ln.fontPS || "SegoeUI",
                    fontFamily: ln.fontFamily || "Segoe UI",
                    fontStyle: ln.fontStyle || "Regular"
                };
            })
            : [
                { text: "Full Name",            size: "20", fontPS: "SegoeUI-Semibold", fontFamily: "Segoe UI",    fontStyle: "Semibold" },
                { text: "Role / Title",         size: "15", fontPS: "SegoeUI-Light",    fontFamily: "Segoe UI",    fontStyle: "Light"    },
                { text: "Organization Name",    size: "18", fontPS: "Bahnschrift",      fontFamily: "Bahnschrift", fontStyle: "Regular"  }
            ];
        return {
            lines: lines,
            leftX: (loaded && loaded.leftX !== null) ? String(loaded.leftX) : (d.leftX || "8.6"),
            topY: (loaded && loaded.topY !== null) ? String(loaded.topY) : (d.topY || "78.03"),
            lineGap: (loaded && loaded.lineGap !== null) ? String(loaded.lineGap) : (d.lineGap || "20"),
            scale: d.scale || "100",
            animType: (loaded && loaded.animType) ? loaded.animType : (d.animType || "slide_up"),
            animParam: (loaded && loaded.animParam !== null && typeof loaded.animParam !== "undefined") ? String(loaded.animParam) : (d.animParam || "10"),
            startSec: (loaded && loaded.startSec !== null) ? String(loaded.startSec) : String(appState.ctiSec || 0),
            animDur: (loaded && loaded.animDur !== null && loaded.animDur > 0) ? String(loaded.animDur) : (d.animDur || "0.55"),
            stagger: (loaded && loaded.stagger !== null && loaded.stagger >= 0) ? String(loaded.stagger) : (d.stagger || "0.12")
        };
    }

    function createCompactRow(labelText, value, onInput) {
        var row = document.createElement("div");
        row.className = "form-row";

        var lbl = document.createElement("div");
        lbl.className = "form-lbl";
        lbl.textContent = labelText;

        var ctrl = document.createElement("div");
        ctrl.className = "form-ctrl";

        var inp = document.createElement("input");
        inp.type = "text";
        inp.className = "ae-input";
        inp.value = value;
        inp.addEventListener("input", function () { onInput(inp.value); });

        ctrl.appendChild(inp);
        row.appendChild(lbl);
        row.appendChild(ctrl);
        return { row: row, label: lbl, input: inp, ctrl: ctrl };
    }

    function renderSignatureEditor(grp) {
        sigDraft = makeSignatureDraft(grp);
        elStickyActions.innerHTML = "";
        elStickyActions.classList.remove("hidden");
        elScroll.innerHTML = "";

        // Sticky Actions bar (always visible above scroll area)
        var btnUpdate = document.createElement("button");
        btnUpdate.type = "button";
        btnUpdate.className = "ae-btn";
        btnUpdate.textContent = grp ? "Update Group" : "Create at CTI";

        var btnNewCTI = document.createElement("button");
        btnNewCTI.type = "button";
        btnNewCTI.className = "ae-btn";
        btnNewCTI.textContent = "+ New at CTI";

        elStickyActions.appendChild(btnUpdate);
        elStickyActions.appendChild(btnNewCTI);

        function markDirty(note) {
            btnUpdate.classList.add("is-dirty");
            if (note) setStatus(note);
        }

        // Signature Lines panel
        var pLines = document.createElement("section");
        pLines.className = "ae-panel";
        pLines.innerHTML = '<div class="ae-panel-title">Signature Lines</div>';
        var sigList = document.createElement("div");
        sigList.className = "sig-list";
        pLines.appendChild(sigList);
        elScroll.appendChild(pLines);

        function rebuildLines() {
            sigList.innerHTML = "";
            sigDraft.lines.forEach(function (ln, idx) {
                var row = document.createElement("div");
                row.className = "sig-row";

                var top = document.createElement("div");
                top.className = "sig-row-top";

                var lbl = document.createElement("span");
                lbl.className = "sig-lbl";
                lbl.textContent = "Line " + (idx + 1) + ":";

                var inpTxt = document.createElement("input");
                inpTxt.type = "text";
                inpTxt.className = "ae-input sig-txt";
                inpTxt.value = ln.text;
                inpTxt.addEventListener("input", function () { ln.text = inpTxt.value; markDirty(); });

                top.appendChild(lbl);
                top.appendChild(inpTxt);

                var meta = document.createElement("div");
                meta.className = "sig-row-meta";

                var szLbl = document.createElement("span");
                szLbl.className = "sig-sz-lbl";
                szLbl.textContent = "Size:";

                var inpSz = document.createElement("input");
                inpSz.type = "text";
                inpSz.className = "ae-input sig-sz";
                inpSz.value = ln.size;
                inpSz.addEventListener("input", function () { ln.size = inpSz.value; markDirty(); });

                // Clickable Font & Weight Picker Trigger
                var btnFont = document.createElement("button");
                btnFont.type = "button";
                btnFont.className = "ae-font-btn";
                btnFont.title = ln.fontFamily + " · " + ln.fontStyle + " (" + ln.fontPS + ")";

                var btnFontLbl = document.createElement("span");
                btnFontLbl.className = "ae-font-btn-lbl";
                btnFontLbl.textContent = ln.fontFamily + " · " + ln.fontStyle;

                var btnFontCaret = document.createElement("span");
                btnFontCaret.className = "ae-font-btn-caret";
                btnFontCaret.textContent = "▾";

                btnFont.appendChild(btnFontLbl);
                btnFont.appendChild(btnFontCaret);

                btnFont.addEventListener("click", function () {
                    openFontPickerModal(ln, function (picked) {
                        ln.fontPS = picked.fontPS;
                        ln.fontFamily = picked.fontFamily;
                        ln.fontStyle = picked.fontStyle;
                        btnFontLbl.textContent = picked.fontFamily + " · " + picked.fontStyle;
                        btnFont.title = picked.fontFamily + " · " + picked.fontStyle + " (" + picked.fontPS + ")";
                        markDirty("Font set to " + picked.fontFamily + " (" + picked.fontStyle + ") — click Update Group.");
                    });
                });

                var btnBelow = document.createElement("button");
                btnBelow.type = "button";
                btnBelow.className = "ae-btn ae-btn-sm";
                btnBelow.textContent = "+ Below";
                btnBelow.addEventListener("click", function () {
                    var inheritedSize = ln.size || "15";
                    var srcFont = (idx === 0)
                        ? { fontPS: "SegoeUI-Light", fontFamily: "Segoe UI", fontStyle: "Light" }
                        : { fontPS: ln.fontPS, fontFamily: ln.fontFamily, fontStyle: ln.fontStyle };
                    sigDraft.lines.splice(idx + 1, 0, {
                        text: "New Line",
                        size: inheritedSize,
                        fontPS: srcFont.fontPS,
                        fontFamily: srcFont.fontFamily,
                        fontStyle: srcFont.fontStyle
                    });
                    rebuildLines();
                    markDirty("Inserted below Line " + (idx + 1) + " — click Update Group.");
                });

                var btnDel = document.createElement("button");
                btnDel.type = "button";
                btnDel.className = "ae-btn ae-btn-icon";
                btnDel.textContent = "x";
                btnDel.disabled = (sigDraft.lines.length <= 1);
                btnDel.addEventListener("click", function () {
                    sigDraft.lines.splice(idx, 1);
                    rebuildLines();
                    markDirty("Removed Line " + (idx + 1) + " — click Update Group.");
                });

                meta.appendChild(szLbl);
                meta.appendChild(inpSz);
                meta.appendChild(btnFont);
                meta.appendChild(btnBelow);
                meta.appendChild(btnDel);

                row.appendChild(top);
                row.appendChild(meta);
                sigList.appendChild(row);
            });
        }

        rebuildLines();

        // Layout & Spacing Panel (Font text boxes removed)
        var pLayout = document.createElement("section");
        pLayout.className = "ae-panel mt-6";
        pLayout.innerHTML = '<div class="ae-panel-title">Layout & Spacing</div>';
        var layoutGrid = document.createElement("div");
        layoutGrid.className = "form-grid";
        layoutGrid.appendChild(createCompactRow("Left Margin X (%):", sigDraft.leftX, function (v) { sigDraft.leftX = v; markDirty(); }).row);
        layoutGrid.appendChild(createCompactRow("Line 1 Y (%):", sigDraft.topY, function (v) { sigDraft.topY = v; markDirty(); }).row);
        layoutGrid.appendChild(createCompactRow("Line Spacing (px):", sigDraft.lineGap, function (v) { sigDraft.lineGap = v; markDirty(); }).row);
        layoutGrid.appendChild(createCompactRow("Overall Scale (%):", sigDraft.scale, function (v) { sigDraft.scale = v; markDirty(); }).row);
        pLayout.appendChild(layoutGrid);
        elScroll.appendChild(pLayout);

        // Animation Timing Panel (with Animation Style selector)
        var pAnim = document.createElement("section");
        pAnim.className = "ae-panel mt-6";
        pAnim.innerHTML = '<div class="ae-panel-title">Animation Timing</div>';
        var animGrid = document.createElement("div");
        animGrid.className = "form-grid";

        // Animation Style selector row
        var animStyleRow = document.createElement("div");
        animStyleRow.className = "form-row";
        var animStyleLbl = document.createElement("div");
        animStyleLbl.className = "form-lbl";
        animStyleLbl.textContent = "Animation Style:";
        var animStyleCtrl = document.createElement("div");
        animStyleCtrl.className = "form-ctrl";
        var selAnimType = document.createElement("select");
        selAnimType.className = "ae-select";
        ANIM_PRESETS.forEach(function (ap) {
            var opt = document.createElement("option");
            opt.value = ap.key;
            opt.textContent = ap.label;
            if (ap.key === sigDraft.animType) opt.selected = true;
            selAnimType.appendChild(opt);
        });
        animStyleCtrl.appendChild(selAnimType);
        animStyleRow.appendChild(animStyleLbl);
        animStyleRow.appendChild(animStyleCtrl);
        animGrid.appendChild(animStyleRow);

        var startRow = createCompactRow("Start (s):", sigDraft.startSec, function (v) { sigDraft.startSec = v; markDirty(); });
        var btnSetCTI = document.createElement("button");
        btnSetCTI.type = "button";
        btnSetCTI.className = "ae-btn ae-btn-sm";
        btnSetCTI.textContent = "Set CTI";
        btnSetCTI.addEventListener("click", function () {
            evalHost("$.global.__CSPanel.getCTI()", function (res) {
                if (res && res.ok) {
                    sigDraft.startSec = String(res.ctiSec);
                    startRow.input.value = sigDraft.startSec;
                    markDirty("Start time set to CTI (" + sigDraft.startSec + "s) — click Update Group to move layers.");
                }
            });
        });
        startRow.ctrl.appendChild(btnSetCTI);

        var durRow = createCompactRow("Duration (s):", sigDraft.animDur, function (v) { sigDraft.animDur = v; markDirty(); });
        var staggerRow = createCompactRow("Line Stagger (s):", sigDraft.stagger, function (v) { sigDraft.stagger = v; markDirty(); });
        var paramRow = createCompactRow("Slide Distance (px):", sigDraft.animParam, function (v) { sigDraft.animParam = v; markDirty(); });

        animGrid.appendChild(startRow.row);
        animGrid.appendChild(durRow.row);
        animGrid.appendChild(staggerRow.row);
        animGrid.appendChild(paramRow.row);
        pAnim.appendChild(animGrid);
        elScroll.appendChild(pAnim);

        function syncAnimFieldsUI(resetDefaults) {
            var preset = getAnimPreset(sigDraft.animType);
            if (resetDefaults) {
                sigDraft.animDur = preset.defaultDur;
                sigDraft.stagger = preset.defaultStagger;
                sigDraft.animParam = preset.defaultParam;
                durRow.input.value = sigDraft.animDur;
                staggerRow.input.value = sigDraft.stagger;
                paramRow.input.value = sigDraft.animParam;
            }
            if (preset.paramLabel) {
                paramRow.label.textContent = preset.paramLabel;
                paramRow.row.classList.remove("hidden");
            } else {
                paramRow.row.classList.add("hidden");
            }
        }

        selAnimType.addEventListener("change", function () {
            sigDraft.animType = selAnimType.value;
            syncAnimFieldsUI(true);
            markDirty();
        });
        syncAnimFieldsUI(false);

        function buildPayload(groupId) {
            var activeScript = appState.library[appState.lastScriptIdx];
            return {
                groupId: groupId || null,
                scriptName: activeScript ? activeScript.name : "Signature Block",
                lines: sigDraft.lines,
                leftX: sigDraft.leftX,
                topY: sigDraft.topY,
                lineGap: sigDraft.lineGap,
                scale: sigDraft.scale,
                animType: sigDraft.animType,
                animParam: sigDraft.animParam,
                startSec: sigDraft.startSec,
                animDur: sigDraft.animDur,
                stagger: sigDraft.stagger
            };
        }

        btnUpdate.addEventListener("click", function () {
            var payload = JSON.stringify(buildPayload(grp ? grp.id : null));
            evalHost("$.global.__CSPanel.applySignatureGroup(" + escStr(payload) + ")", function (res) {
                if (res && res.ok) {
                    applyServerState(res, false);
                } else if (res && res.error) {
                    showModal("After Effects", res.error, [{ label: "OK" }]);
                }
            });
        });

        btnNewCTI.addEventListener("click", function () {
            var payload = JSON.stringify(buildPayload(null));
            evalHost("$.global.__CSPanel.createSignatureGroupAtCTI(" + escStr(payload) + ")", function (res) {
                if (res && res.ok) {
                    applyServerState(res, false);
                } else if (res && res.error) {
                    showModal("After Effects", res.error, [{ label: "OK" }]);
                }
            });
        });
    }

    function renderGenericGroupInspector(grp) {
        elStickyActions.innerHTML = "";
        elStickyActions.classList.remove("hidden");
        elScroll.innerHTML = "";

        var btnApply = document.createElement("button");
        btnApply.type = "button";
        btnApply.className = "ae-btn";
        btnApply.textContent = "Update Layers";

        var btnDelGrp = document.createElement("button");
        btnDelGrp.type = "button";
        btnDelGrp.className = "ae-btn";
        btnDelGrp.textContent = "Delete Group";

        elStickyActions.appendChild(btnApply);
        elStickyActions.appendChild(btnDelGrp);

        var pGen = document.createElement("section");
        pGen.className = "ae-panel";
        pGen.innerHTML = '<div class="ae-panel-title">Group Layers (' + grp.genericLayers.length + ')</div>';

        var drafts = grp.genericLayers.map(function (gl) {
            return {
                name: gl.name,
                isText: gl.isText,
                text: gl.text,
                fontSize: gl.fontSize,
                inPoint: gl.inPoint,
                opacity: gl.opacity
            };
        });

        drafts.forEach(function (d) {
            var card = document.createElement("div");
            card.className = "gen-card";
            var title = document.createElement("div");
            title.className = "gen-card-title";
            title.textContent = d.name;
            card.appendChild(title);

            var grid = document.createElement("div");
            grid.className = "form-grid";
            if (d.isText) {
                grid.appendChild(createCompactRow("Text:", d.text, function (v) { d.text = v; }).row);
                grid.appendChild(createCompactRow("Font Size:", d.fontSize, function (v) { d.fontSize = v; }).row);
            }
            grid.appendChild(createCompactRow("In Point (s):", d.inPoint, function (v) { d.inPoint = v; }).row);
            grid.appendChild(createCompactRow("Opacity (%):", d.opacity, function (v) { d.opacity = v; }).row);
            card.appendChild(grid);
            pGen.appendChild(card);
        });

        elScroll.appendChild(pGen);

        btnApply.addEventListener("click", function () {
            var payload = JSON.stringify({ groupId: grp.id, layers: drafts });
            evalHost("$.global.__CSPanel.applyGenericGroup(" + escStr(payload) + ")", function (res) {
                if (res && res.ok) {
                    applyServerState(res, false);
                } else if (res && res.error) {
                    showModal("After Effects", res.error, [{ label: "OK" }]);
                }
            });
        });

        btnDelGrp.addEventListener("click", function () {
            evalHost("$.global.__CSPanel.deleteCompGroup(" + escStr(grp.id) + ")", function (res) {
                if (res && res.ok) {
                    applyServerState(res, false);
                }
            });
        });
    }

    function renderHintPanel(title, text) {
        elStickyActions.innerHTML = "";
        elStickyActions.classList.add("hidden");
        elScroll.innerHTML = "";
        var p = document.createElement("section");
        p.className = "ae-panel";
        var t = document.createElement("div");
        t.className = "ae-panel-title";
        t.textContent = title;
        var msg = document.createElement("div");
        msg.className = "hint-text";
        msg.textContent = text;
        p.appendChild(t);
        p.appendChild(msg);
        elScroll.appendChild(p);
    }

    function renderBody() {
        var grp = getSelectedGroup();
        if (grp) {
            if (grp.kind === "SIG") {
                renderSignatureEditor(grp);
            } else {
                renderGenericGroupInspector(grp);
            }
            return;
        }

        if (appState.library.length === 0) {
            renderHintPanel(
                "No Active Script Loaded",
                "Click '+ Add Script' above to import a .jsx script into AppData.\n\nOnly scripts you import will appear in Active Script and persist across restarts."
            );
            return;
        }

        var entry = appState.library[appState.lastScriptIdx] || appState.library[0];
        renderHintPanel(
            "Ready to Run",
            "Click 'Run Script' above to execute '" + entry.name + "' at the CTI. Any layers it creates will be color-tagged and editable right here."
        );
    }

    function applyServerState(res, markPendingBlueIfHasScripts) {
        if (!res || !res.ok) return;
        appState.libraryFolder = res.libraryFolder || appState.libraryFolder;
        appState.library = res.library || [];
        if (typeof res.selectedScriptIdx === "number") {
            appState.lastScriptIdx = res.selectedScriptIdx;
        } else if (typeof res.lastScriptIdx === "number") {
            appState.lastScriptIdx = res.lastScriptIdx;
        }
        appState.compName = res.compName || null;
        appState.ctiSec = res.ctiSec || 0;
        appState.groups = res.groups || [];
        appState.activeGroupId = res.activeGroupId || null;
        appState.sigDefaults = res.sigDefaults || {};

        if (typeof markPendingBlueIfHasScripts === "boolean") {
            appState.runBtnPendingBlue = markPendingBlueIfHasScripts && appState.library.length > 0;
        }

        renderScriptDropdown();
        renderGroupsDropdown();
        renderBody();
        if (res.statusMsg) setStatus(res.statusMsg);
    }

    // ---------- Event Listeners ----------

    elDdlScript.addEventListener("change", function () {
        var idx = elDdlScript.selectedIndex >= 0 ? elDdlScript.selectedIndex : 0;
        appState.lastScriptIdx = idx;
        appState.runBtnPendingBlue = appState.library.length > 0;
        updateRunButtonUI();
        evalHost("$.global.__CSPanel.saveLastScriptIdx(" + idx + ")");
        if (!getSelectedGroup()) renderBody();
    });

    elDdlGroup.addEventListener("change", function () {
        var val = elDdlGroup.value;
        appState.activeGroupId = val || null;
        elScroll.scrollTop = 0;
        renderBody();
    });

    elBtnRefresh.addEventListener("click", function () {
        evalHost("$.global.__CSPanel.getState(" + escStr(appState.activeGroupId || "") + ")", function (res) {
            if (res && res.ok) {
                applyServerState(res);
                setStatus("Synced " + appState.groups.length + " group(s) from comp.");
            }
        });
    });

    elBtnInfo.addEventListener("click", function () {
        if (appState.library.length === 0) {
            showModal(
                "AppData Library",
                "No scripts added yet.\n\nAppData Library Folder:\n" + appState.libraryFolder + "\n\nClick '+ Add Script' to save scripts persistently.",
                [{ label: "OK" }]
            );
            return;
        }
        var entry = appState.library[appState.lastScriptIdx] || appState.library[0];
        showModal(
            entry.name,
            "Stored in AppData (persists across restarts):\n" + entry.libPath + "\n\nOriginal source path:\n" + (entry.sourcePath || "(unknown)"),
            [{ label: "OK" }]
        );
    });

    elBtnAdd.addEventListener("click", function () {
        setStatus("Choose a .jsx / .jsxbin script...");
        evalHost("$.global.__CSPanel.addScript()", function (res) {
            if (!res || res.cancelled) {
                setStatus("Add script cancelled.");
                return;
            }
            if (res.ok) {
                applyServerState(res, true);
            } else if (res.error) {
                showModal("Error", res.error, [{ label: "OK" }]);
            }
        });
    });

    elBtnDel.addEventListener("click", function () {
        if (appState.library.length === 0) return;
        var entry = appState.library[appState.lastScriptIdx] || appState.library[0];
        var srcFolder = "original";
        if (entry.sourcePath) {
            var parts = entry.sourcePath.replace(/\\/g, "/").split("/");
            if (parts.length >= 2) srcFolder = parts[parts.length - 2];
        }
        showModal(
            "Delete from AppData",
            "Delete '" + entry.name + "' from AppData library?\n(Your original file in " + srcFolder + "/source, if it's still there :), will not be deleted.)",
            [
                { label: "Cancel" },
                {
                    label: "Delete",
                    onClick: function () {
                        evalHost("$.global.__CSPanel.deleteScript(" + escStr(entry.id) + ")", function (res) {
                            if (res && res.ok) {
                                applyServerState(res, true);
                            }
                        });
                    }
                }
            ]
        );
    });

    elBtnRun.addEventListener("click", function () {
        if (appState.library.length === 0) return;
        var idx = appState.lastScriptIdx || 0;
        appState.runBtnPendingBlue = false;
        updateRunButtonUI();
        setStatus("Running script...");

        evalHost("$.global.__CSPanel.runScript(" + idx + ", " + escStr(appState.activeGroupId || "") + ")", function (res) {
            if (res && res.ok) {
                elScroll.scrollTop = 0;
                applyServerState(res, false);
            } else if (res && res.error) {
                showModal("Script Error", res.error, [{ label: "OK" }]);
                setStatus("Script error.");
            }
        });
    });

    // Close modals cleanly on backdrop click or Escape
    elModalOverlay.addEventListener("click", function (ev) {
        if (ev.target === elModalOverlay) elModalOverlay.classList.add("hidden");
    });
    elFontOverlay.addEventListener("click", function (ev) {
        if (ev.target === elFontOverlay) elFontOverlay.classList.add("hidden");
    });
    document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") {
            elModalOverlay.classList.add("hidden");
            elFontOverlay.classList.add("hidden");
        }
    });

    // Always evaluate the latest host.jsx on panel open so updates take effect on panel reload
    function initLoad() {
        var hostPath = csInterface.getSystemPath(SystemPath.EXTENSION) + "/host/host.jsx";
        csInterface.evalScript("$.evalFile(" + escStr(hostPath) + ")", function () {
            evalHost("$.global.__CSPanel && $.global.__CSPanel.getState('')", function (res, raw) {
                if (res && res.ok) {
                    applyServerState(res, true);
                } else {
                    setStatus("Host not ready (" + (raw || "no response") + "). Click Refresh.");
                }
            });
        });
    }
    initLoad();
})();
