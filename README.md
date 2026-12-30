# Custom Script Panel for Adobe After Effects

A dockable **CEP Extension Panel** (`Window → Extensions → Custom Script`) for **Adobe After Effects CC 2020 (17.0)+** that stores, launches, and tracks external `.jsx` / `.jsxbin` scripts in a persistent AppData library and lets you inspect and update generated layer groups independently inside the side panel.

---

## Features

- **Persistent Script Library:** Scripts imported via **`+ Add Script`** are copied to your local After Effects AppData folder (`CustomScript_Library/scripts_manifest.json`) and remain available across restarts and crashes.
- **Safe Non-Destructive Delete:** Clicking **`Delete`** only removes the copied script from the AppData library—your original file on disk and any layers already created in your compositions remain untouched.
- **Independent Color-Coded `Comp Groups`:** Each script run tags newly created layers with a unique After Effects timeline label color and `[CS_GRP:...]` metadata so multiple runs of the same script can be tracked and edited independently in the **`Comp Groups`** dropdown.
- **Rich Text / Signature Block Inspector & Universal Layer Inspector:**
  - Searchable **System Font & Weight Picker** modal card (populated from Adobe's local font cache `AdobeFnt*.lst`)
  - Dynamic multi-line editor (`+ Below` / `x` per line) with live **`Layout & Spacing`** controls
  - **`Animation Style`** presets (`Fade + Slide Up`, `Fade + Slide Left`, `Pop + Scale In`, `Pure Fade`) with dynamic timing options and **`Set CTI`** sync
  - Universal inspector (`Text`, `Font Size`, `In Point`, `Opacity`) for general scripts creating text or non-text layers
- **Native Mouse-Wheel Scrolling & Responsive Layout:** Smooth Chromium scrollbar/wheel scrolling (`#settingsScroll`) and flexbox layout that wraps compactly in narrow sidebars and stretches full-width in wider panels.

---

## Requirements

- **Adobe After Effects 2020 (v17.0) or later** (Windows or macOS)
- In After Effects Preferences → **Scripting & Expressions**, enable **Allow Scripts to Write Files and Access Network** (required by external `.jsx` scripts that read/write files).

---

## Installation

### Windows (1-Click)
1. Download or clone this repository (or download the latest `.zip` from **Releases**).
2. Double-click **`install-windows.bat`** *(or run `install-windows.ps1` in PowerShell)*.
   - Copies `com.nmohammad.customscript` into `%APPDATA%\Adobe\CEP\extensions\com.nmohammad.customscript`.
   - Enables Adobe's `PlayerDebugMode = 1` flag under `HKCU\Software\Adobe\CSXS.*` so local unsigned CEP panels load.
3. **Restart After Effects** and open **Window → Extensions → Custom Script**.

### macOS
1. Open Terminal in the repo folder and run:
   ```bash
   chmod +x install-mac.sh && ./install-mac.sh
   ```
2. **Restart After Effects** and open **Window → Extensions → Custom Script**.

### Manual Installation
Copy the `com.nmohammad.customscript/` folder to:
- **Windows:** `%APPDATA%\Adobe\CEP\extensions\com.nmohammad.customscript`
- **macOS:** `~/Library/Application Support/Adobe/CEP/extensions/com.nmohammad.customscript`

Then enable `PlayerDebugMode = 1` for your CSXS version (`CSXS.9` for AE 2020, `CSXS.10` / `CSXS.11` / `CSXS.12` for newer CC versions) and restart After Effects.

---

## Usage

1. Click **`+ Add Script`** to import any `.jsx` or `.jsxbin` script into your persistent library.
2. Select a script in **`Active Script`** (`?` displays its stored AppData path and original source path).
3. Click **`Run Script`** to execute it inside the active composition. New layers created by the script are automatically grouped, color-labeled, and loaded into **`Comp Groups`**.
4. Switch between **`Comp Groups`** to edit any instance independently, move its start time to the current playhead (**`Set CTI`** → **`Update Group`**), or click **`+ New at CTI`** to duplicate a group at the current playhead.

---

## Repository Structure

```text
AfterEffects-CustomScript-ViewingPlugin/
├── com.nmohammad.customscript/   # CEP Extension bundle (CSXS/manifest.xml, host/host.jsx, UI)
├── install-windows.ps1           # Windows installer + PlayerDebugMode setup
├── install-windows.bat           # Windows double-click installer wrapper
├── install-mac.sh                # macOS installer + PlayerDebugMode setup
└── README.md
```
