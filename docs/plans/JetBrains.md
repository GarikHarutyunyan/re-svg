# Independent JetBrains track

Planned. Start native research independently. Within each preview follow ticket order, using the previous preview as baseline. Require compatible local CLI capabilities for write operations. Apply the [integration matrix](Font.md) as features overlap. Follow the [host contract](../ARCHITECTURE.md).

Verify shared import behavior before enabling imports. Target WebStorm first and verify IntelliJ IDEA before stable. Evaluate PhpStorm, Rider and PyCharm separately based on available modules and test results. No plugin release gates npm v1.3.0 or v1.4.0.

Keep Kotlin sources, Gradle build, plugin.xml, tests, README and changelog in `extensions/jetbrains/`. Publish a plugin ZIP to JetBrains Marketplace from a dedicated workflow using tags such as `jetbrains-v0.1.0`. Record supported IDE builds, Node, npm package and CLI compatibility for each release.

### JetBrains v0.1.0 · WebStorm explorer, picker and gallery preview

- [ ] **JB01 · Build the plugin.** Register a Re Svg tool window and Open Icon Gallery action. Keep native actions available on supported builds without JCEF. Install the ZIP in a clean WebStorm sandbox and verify lazy activation.
- [ ] **JB02 · Read local assets.** Use a Kotlin reader for the V2a contract and the same JS and TS fixtures as VS Code. Verify font hashes and project boundaries. Offer manual setup guidance for missing assets. Browse without starting Node.
- [ ] **JB03 · Embed the shared gallery.** On explicit gallery request, check JCEF support before creating a browser or loading gallery assets. Host JCEF in a custom file editor tab keyed by app. Reuse the tab on repeat requests and dispose of the browser and listeners on close. Validate bridge messages and restrict navigation. Where unavailable, offer to open the existing browser gallery with explicit launch and cleanup controls.
- [ ] **JB04 · Verify browsing.** Compare generated glyphs, ordering, search and clipboard formats with VS Code. Test automatic refresh after CLI changes, reconciliation on focus, keyboard use, dark and light themes and empty results.
- [ ] **JB04a · Native Icon Explorer.** Use a JBList in the Re Svg tool window with names, IDs, Copy, Refresh and Open Icon Gallery actions. Verify keyboard navigation, empty states, retry and selection preservation after refresh. Fetch project data off the UI thread.
- [ ] **JB04b · Native Quick Picker.** Register Quick Pick Icon in Find Action and the keymap. Search a native popup by name or ID in the selected app. Enter copies in the configured format. Escape restores focus without changing the clipboard or document. Test with the tool window closed and JCEF unavailable.
- [ ] **JB04c · Match JetBrains themes.** Pass current IDE UI colors and font settings through the JCEF bridge on load and on look-and-feel changes. Test light, dark and high-contrast themes where supported. Check focus, glyphs and retained filters during live switches. Verify tab reuse, switching to source and clean close and reopen.
- [ ] **JB05 · Release the preview.** Test native-only browsing, on-demand gallery loading, malformed data, refresh and project disposal. Verify no generation or server launch during browsing. Publish the read-only preview and document fallback limitations.

### JetBrains v0.2.0 · Guided project setup

- [ ] **JB02a · Run the project CLI.** Implement the CLI contract via ProcessBuilder off the UI thread. Drain both streams and serialize generation per app. Test lock errors, module switching, cancellation, disposal and no idle process.
- [ ] **JB06 · Resolve the app.** Select a module in a multi-app project. Detect ready, unconfigured, missing and incompatible installations. Verify switching modules cannot write to the previous app.
- [ ] **JB07 · Host the shared wizard.** Connect native folder pickers and preview JS or TS settings, wrapper paths and generated files. Verify cancellation and existing projects preserve user edits.
- [ ] **JB08 · Install with consent.** Detect npm, pnpm, Yarn or Bun and resolve conflicting metadata with the user. Display command, version, target and manifest changes. Run only after confirmation and recheck local resolution.
- [ ] **JB09 · Finish or resume.** Create missing config without overwriting existing settings. Generate via JB02a from existing sources or open the empty source directory. Retry interrupted setup without overwriting config. Build a sample app after closing the IDE.

### JetBrains v0.3.0 · Import and configuration

- [ ] **JB10 · Review SVGs.** Support picker and drop imports, row removal and renaming. Verify malformed SVGs and collisions produce the same feedback as VS Code and cancellation writes nothing.
- [ ] **JB11 · Apply approved batches.** Reject stale reviews after external edits. Verify one generation per approved batch via JB02a, preserved glyph IDs and refresh of the explorer, picker and any open gallery without losing filters. Test corrected retries.
- [ ] **JB12 · Configure and regenerate.** Connect the shared Config view and manual generation action. Handle mapping warnings and conflicting saves. Confirm CLI output matches and edited wrappers survive.

### JetBrains v0.4.0 · Editor actions

- [ ] **JB13 · Insert Icon.** Reuse the native popup in insertion mode from JSX and TSX. Preserve the original insertion point, respect renamed components and cancel safely if the document changed.
- [ ] **JB14 · Resolve imports.** Use available language support to reuse aliases and avoid duplicate bindings. Verify a single undo reverses insertion and imports. Offer copy when language support is missing.
- [ ] **JB15 · Navigate to source.** Resolve a reference to the correct module’s SVG. Test duplicate names and missing files. Route project tree imports through the existing review flow.

### JetBrains v0.5.0 · Native previews

- [ ] **JB16 · Preview on hover.** Render the correct glyph for recognized references and refresh after regeneration. Avoid previews on unrelated identifiers.
- [ ] **JB17 · Prototype gutter icons.** Provide a toggle and source navigation. Measure scrolling and indexing on large files and keep generation off the UI thread.
- [ ] **JB18 · Handle limited IDE capabilities.** Disable unsupported editor features independently. Verify the gallery remains usable during indexing and without optional language plugins.

### JetBrains v1.0.0 · Stable multi-IDE release

- [ ] **JB19 · Verify compatibility.** Run Plugin Verifier and install the packaged plugin on the oldest and newest supported WebStorm and IntelliJ IDEA builds. Record OS, JCEF and fallback results. Advertise only tested combinations.
- [ ] **JB20 · Test recovery and isolation.** Exercise untrusted projects, two concurrent apps, incompatible CLI versions, interrupted installs and failed writes. Verify no cross-project changes and no lost mappings.
- [ ] **JB21 · Publish stable.** Require applicable interoperability results for this plugin. Test clean installation, preview upgrade and uninstall. Rebuild the React app and run the CLI after removal. Publish screenshots, compatibility, setup, trust and troubleshooting guidance alongside release notes.
