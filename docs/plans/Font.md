# Font releases

All tickets Planned unless explicitly labelled. Follow explicit order below. W1–W6 run in order, W10 needs W4 and V8. V7 follows V2. V5 is optional. Each ticket includes regression tests for its observable outcome. Follow [verification](../TESTING.md).

## VS Code 0.3.0

From a JSX or TSX file, run **Re Svg: Insert Icon**, search by name or ID and insert a working component without leaving the editor. Keep gallery copy preferences independent of insertion.

**Planned pull requests in merge order**

1. **Insert React icons using existing imports** (EXT16). Use native Quick Pick with the selected project's verified snapshot. Reuse the existing component binding, including aliases. Start with one empty selection in JSX content. If the import is missing, explain why insertion is unavailable. Test cancellation, project mismatch and changes to the document, cursor or project while the picker is open. Leave the document and clipboard untouched in those cases.
2. **Add missing React imports during icon insertion** (EXT17). Resolve the project's component export, extend a compatible import or add one when unambiguous. Stop with an explanation for binding conflicts or uncertain paths. Apply the import and component together so one undo restores the file. Compile JavaScript and TypeScript fixtures after repeated insertion and verify imports stay unique.
3. **EXT25 · Prepare the Visual Studio Code extension 0.3.0 preview**. Document the command and limitations in the extension README and changelog. Bump the extension version only. Test the packaged extension in the playground with existing and missing imports, cancellation and undo before publishing.

EXT16 and EXT17 must revalidate URI, version, selection, project and cancellation immediately before applying edits. Verify one undo, alias reuse and no changes on stale state in the extension host.

## npm 1.1.0

The lock governs cooperating writers only. Recheck external modifications before publication and surface detected conflicts. Test external replacement during review and document residual race windows.

Start with W7 and W8. Then complete V9, SAFE1, W9, V8 and V10 in that order. Watch follows that sequence. Browser search can ship independently within this release.

- [ ] **W7 · Serialize project writes.** Use one core lock per canonical project root across CLI, server and watch operations. Cover configuration, SVG changes, ID allocation, mapping and output replacement. Recheck disk state under the lock and hold it through commit or rollback. Verify separate projects run independently.
- [ ] **W8 · Recover interrupted writes.** Bound lock waits and report contention. Verify ownership on release and before reclaiming abandoned locks. Kill a writer mid-update and verify recovery restores a consistent asset set without taking a live writer’s lock.

- [ ] **V9 · Reject stale edits.** Bind config saves and import reviews to the relevant on-disk versions. Revalidate under the shared lock before writing. Return actionable conflicts through HTTP and editor adapters, preserve drafts and require renewed approval for stale imports. Verify no silent overwrites or ID reuse.

- [ ] **SAFE1 · Publish complete generations.** Stage and validate outputs before replacement. Inject failures between replacements and before commit. Verify recovery restores a complete generation including mappings and leaves edited wrappers intact.

- [ ] **W9 · Deduplicate automatic generation.** After acquiring the lock, compare current SVG contents, config, mappings and generator version with the last successful run. Skip only if outputs still validate. Race two watchers and a CLI run. Verify one effective generation, no feedback loop and repair of missing outputs.

- [ ] **V8 · Track committed revisions.** Publish a shared project revision after successful writes under the core lock. Observe filesystem changes and reconcile on focus or reconnect. Refresh inactive clients on next use. Test lost and duplicate events.

- [ ] **V10 · Race processes.** Exercise independent CLI processes and a gallery server in CI. Race imports, saves and generation, kill a writer and lose events. Verify recovery, coherent revisions, stable IDs and valid outputs. Repeat after watch integration.

- [ ] **W1 · Watch input folders.** Start and stop watching configured SVG folders with the development server.
- [ ] **W2 · Regenerate automatically.** Group rapid saves into one generation and prevent overlapping runs.
- [ ] **W3 · Handle file changes.** Test additions, renames and deletions while preserving mappings for unchanged icons.
- [ ] **W4 · Refresh the gallery.** Show updated icons after successful generation without a manual reload.
- [ ] **W5 · Report failures.** Identify invalid files in the terminal and recover after a corrected save.
- [ ] **W6 · Verify React integration.** Run alongside a React development server and confirm generated changes appear in the app.

- [ ] **W10 · Refresh after external writes.** Invalidate browser caches on committed changes from other processes. Notify connected galleries and reconcile on reconnect. Test external edits, failed generation and retries without displaying partial assets or discarding unsaved configuration.

- [ ] **SEARCH1 · Ship browser search.** Verify shared filtering in the packed browser gallery against the archived U5–U7b scenarios. Check clear, keyboard focus, copying and import. Update README and npm notes and run package checks.

## VS Code 0.4.0

- [ ] **SYNC1 · Reconcile snapshots.** After EXT25 and npm 1.1, detect supported revision capabilities. Test older packages with manual refresh and explicit limitations. Drop stale responses and recover missed events on focus without losing search, selection or tab.
- [ ] **SYNC2 · Protect edits.** After SYNC1 and V9 retain dirty drafts on conflict, renew stale import approvals and retry from disk. Exercise X1–X5 with browser and CLI, including duplicate events and restart.

- [ ] **SYNC3 · Verify preview upgrades.** After SYNC2 repeat live keyboard, theme, Explorer, drag-and-drop and package manager checks left open in 0.2. Record tested versions and failures.

## npm 1.2.0

After npm 1.1 identify real adapter duplication. Prefer simple functions for snapshots, review, import, save, generation and validation. Evaluate structured generation, inventory, status, validation and diagnostics including check, doctor and JSON options. Decide names, schemas and export boundaries only after caller analysis. Keep existing flags, bin, default behavior and exit semantics. Record rejected surfaces and rationale.

- [ ] **V2 · Define a supported package API.** Where justified expose a documented entry point for reading config and gallery data, validating and reviewing SVGs, applying approved imports, generating assets and saving config. Specify version compatibility, result types and actionable errors. Exercise the exported entry point from a packed consumer without private imports.

- [ ] **V7 · Publish CLI compatibility fixtures.** Compare available adapters against the same config, generated metadata, errors and exit statuses. If structured output is needed, specify an opt-in --json format, test older CLI fallback and preserve existing human-readable output.

Deferred pending measured need.

- [ ] **V5 · Decide whether a persistent worker is justified.** Benchmark cold launch, repeated generation, peak memory and UI latency on small and large projects. Record any unmet cancellation, progress or notification needs. Evaluate a structured CLI output option first. Keep short-lived commands unless measurements or a reproducible requirement justify a worker. Document the decision and open a separate implementation milestone only if warranted. If approved, prototype versioned JSON-RPC over stdio behind IGenerationProvider with lazy startup, capability negotiation, cancellation, idle shutdown, crash recovery and CLI fallback. Test both clients before adoption.

## VS Code 1.0.0

After SYNC3 and compatibility review against npm 1.2, run EXT20–EXT23 independently and X1–X6 for supported surfaces. EXT24 requires these results, documented recovery and passing insertion, setup, import and gallery regressions.

- [ ] **EXT20 · Verify multi-root projects.** Select and remember a project per workspace, recover when a folder disappears and isolate config, CLI commands and generated assets across two apps with different package versions.
- [ ] **EXT21 · Verify local and remote environments.** Run setup, generation, copy and import on Windows, macOS and Linux and in Remote SSH, WSL and Dev Containers. Confirm tools and paths resolve on the workspace machine.
- [ ] **EXT22 · Test compatibility and recovery.** Exercise the oldest and newest supported package versions, unsupported versions, interrupted installs, CLI failures and failed imports. Verify retries preserve user files and glyph IDs.
- [ ] **EXT23 · Measure large galleries.** Record collection size, startup time, filtering latency, refresh time and memory across repeated panel opens. Set regression thresholds from the measurements and investigate regressions before release.
- [ ] **EXT24 · Sign off and publish.** Require applicable sign-off above. Test a clean install, preview upgrade and uninstall from packaged builds. Run the project CLI and React build after uninstall. Publish Marketplace screenshots, setup, compatibility, trust and troubleshooting guidance with the stable changelog.

## Interoperability matrix

Apply to CLI, browser and VS Code first. Add JetBrains pairwise as operations land and run all three together when supported. Use packaged builds and a disposable app. Record unsupported combinations separately. Each scenario is independent. X6 collects the applicable results.

- [ ] **X1 · Verify shared refresh.** Import from each interface in turn. Check the other participants update automatically, including glyphs, names, mappings and native lists. Reopen closed views and verify current data.
- [ ] **X2 · Race writes.** Trigger concurrent generation for identical inputs, then import different and colliding icons simultaneously. Verify one effective generation per input state, unique IDs, stable existing mappings and no lost files.
- [ ] **X3 · Resolve conflicts.** Save competing config edits and approve an outdated import review. Confirm the stale client preserves its draft, explains the conflict and succeeds after reload and fresh review.
- [ ] **X4 · Check external edits.** Add, modify, rename and delete SVGs outside the IDEs. Test a missed event and a disconnected browser. Confirm convergence without refresh loops or repeated generation.
- [ ] **X5 · Exercise failure and shutdown.** Interrupt a CLI process during a write and verify safe lock recovery. Close each editor and stop the CLI separately. Confirm surviving clients remain usable and restarted clients recover the latest state.
- [ ] **X6 · Record joint sign-off.** Record OS, IDE, extension, Node and package versions, results and issue links. Resolve failures and rerun affected cases before clearing the relevant release check. Repeat affected checks if either candidate changes synchronization behavior.


## npm 1.4.0

After npm 1.3, run P1 before deciding on P3. Coordinate with [conversion measurements](Conversion.md).

- [ ] **P1 · Measure repeat builds.** Time a full build, an unchanged rerun, and a rerun after adding one SVG to a representative set. Identify which step accounts for the delay before choosing a caching strategy.

P2 is Superseded by W9. Verify unchanged builds against W9 before considering further reuse.

- [ ] **P3 · Reuse work after one icon changes.** If measurements justify it, reuse unaffected work while rebuilding each combined font that needs the new glyph. Compare the rendered icons and metadata with a clean build after adding, editing, or removing an SVG.
