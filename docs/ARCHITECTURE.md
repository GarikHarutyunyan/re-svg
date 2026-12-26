# Local-first product boundaries

## Font collection

Keep source discovery, stable mappings, font publication, typed wrapper scaffolding, inventory, gallery, imports and future watch together. Preserve the [public contracts](../README.md), including generateIconFont, re-svg-pack/react and edited wrappers. Existing JSON react.componentName and componentPath describe the font wrapper.

Coordinate cooperating writers through the same core operation. External tools can ignore locks. Detect observed drift and reconcile from disk. Never advertise exclusive control of arbitrary edits.

### Shared editor architecture

Keep independent Marketplace releases. Reuse React components and typed gallery operations. Keep the browser HTTP adapter.

**VS Code browsing.** Use a sidebar WebviewView and a single editor WebviewPanel backed by the same project controller. Load each view on demand. Keep the JetBrains native explorer separate.

**Gallery editor tab.** Restore the selected section and search when returning to Re Svg. Keep setup and configuration in the same tab.

**Editor theme.** Map host UI colors and typography to shared CSS variables for the React gallery. Cover backgrounds, text, borders, controls, hover, selection and keyboard focus. Apply live theme changes without resetting gallery state. Preserve the icon preview font and standalone browser theme.

Verify opening the VS Code sidebar alone does not open an editor, write files or start the CLI. Test JetBrains native browsing without loading JCEF.

| Layer | Responsibility |
| --- | --- |
| React gallery and setup | Call the shared host interface. Keep IDE imports and filesystem access out of UI components. |
| VS Code | TypeScript controller, sidebar WebviewView and editor WebviewPanel in `extensions/vscode/`. |
| JetBrains | Kotlin controller, native tool window, searchable popup and JCEF JavaScript bridge in `extensions/jetbrains/`. |
| Native controllers | Enforce trust, validate paths and messages, own clipboard and dialogs, and track short-lived commands per app. |
| CLI generation | Resolve the installed project CLI and invoke it once per explicit operation. Read results from generated assets after successful exit. |

### CLI execution contract for both editors

**Two entry points.** Keep `npx icon-gen dev` fully usable without extensions. Its HTTP server serves the browser gallery and calls the core directly. Each extension bundles the compiled React UI. Load scripts, styles and generated fonts through scoped Webview resources or a JCEF resource handler. Restrict access to approved assets and refresh changed fonts after generation. Verify embedded browsing and generation with no HTTP listener, even when a separate CLI gallery is running.

**Process ownership.** Browse without spawning a process. In trusted projects, resolve Node and the local re-svg-pack bin on the workspace machine. Pass the bin path, --config and the absolute config path as separate arguments without a shell, using the app root as working directory. Never fall back to a global command or implicit download.

**Completion and recovery.** Allow one generation at a time per app per controller. Capture exit status and diagnostics without parsing success messages. On success reload verified outputs. On a lock conflict, timeout or interruption show what changed, reconcile disk state and offer explicit retry. Never force-unlock another process. Dispose of owned children and listeners on shutdown.

**Before W7–W10.** Rely on existing inventory and codepoint locks for generation only. Recheck files before writes and reject stale reviews. Document that simultaneous external edits are not fully coordinated. Keep refresh on command and focus. Defer automatic generation and cross-process synchronization.

**Installation policy.** For guided font setup follow the host release plan. React projects need `re-svg-pack` as a regular application dependency because the wrapper imports `re-svg-pack/react`. Never silently install, upgrade or fall back to a global package. Preserve user edits and mappings. Removing either integration must leave CLI, builds and CI functional.

## Font write boundaries

Use the canonical project root as the coordination key. Compare configuration and approved import contents under lock before allocating glyphs. Publish a revision only after committing a validated set. Keep recovery information until rollback or completion is verified. Treat notifications as hints and reload after gaps. Report conflicts with enough detail to recover drafts and repeat review.

## Asset conversion target

Keep a separate one-shot module in re-svg-pack. CLI and trusted IDE actions use one implementation. Share only proven common parsing, safety, diagnostics or configuration functions. Measure lazy loading separately from install cost. Require evidence before splitting packages.

Convert logos, illustrations, diagrams, decorative artwork and icons independently of font projects. Each output belongs to the developer immediately. Moves, edits, renames and deletion end there. No renderer switch, registry, inventory, barrel requirement, central directory, history, synchronization, watcher or persistent gallery. Optional previews must be inert.

Conversion policy below is planned. Resolve open choices in [conversion milestones](plans/Conversion.md). If source identity or content cannot safely be verified at removal, retain both files and report partial success. Explain potential broken imports and CSS when enabling deletion.

## Transformation engine and generation standards

### SVGR

Evaluate SVGR as the preferred internal SVG-to-React transformation engine.

Use the minimum required dependencies.

SVGR is an implementation detail, not the public configuration model.

Do not expose arbitrary SVGR options or automatically load external SVGR configuration.

Re Svg should own and document its generation standards.

Do not use SVGO in the initial implementation.

Do not introduce automatic optimization that could change artwork, remove meaningful structure or reduce editability.

Validate the transformation approach through a proof of concept before committing to implementation details.

### Generated component structure

Generate one component per SVG and one component file per generated component.

Support JavaScript and TypeScript:
- JSX.
- TSX.

For TypeScript, use `SVGAttributes<SVGSVGElement>` imported as a type from React.

Do not use `ComponentPropsWithoutRef`.

Support standard native SVG attributes through root SVG props.

Spread native props after generated root attributes so developers can override them.

Do not automatically generate:
- forwardRef.
- Explicit ref handling.
- React.memo.
- Custom size props.
- Custom accessibility props.
- Runtime dependencies on Re Svg.
- Runtime dependencies on SVGR.
- A `use client` directive.

Generated components must remain independently usable after Re Svg is removed from the consumer project.

### Project coding conventions

Support configurable:
- JavaScript or TypeScript.
- Function declaration or arrow-function component.
- Named or default export.
- Component name prefix.
- Component name suffix.
- Output pattern.
- JSX runtime.

Use sensible documented defaults.

Recommended starting defaults:
- TypeScript.
- Function declaration.
- Named export.
- Empty component prefix and suffix.
- Automatic JSX runtime.
- One component file alongside the original SVG.

These specific defaults may be refined during technical planning where existing project conventions or evidence justify changes.

Support classic JSX runtime for projects requiring it.

Do not confuse coding preferences with engineering quality requirements.

### Component naming

Convert source filenames into valid PascalCase React component identifiers.

For example:
- arrow-left.svg → ArrowLeft.
- With suffix Svg → ArrowLeftSvg.
- With prefix App and suffix Svg → AppArrowLeftSvg.

Define predictable behavior for:
- Hyphens.
- Underscores.
- Spaces.
- Numeric prefixes.
- Invalid identifier characters.
- Reserved identifiers.
- Unicode filenames.
- Naming collisions.
- Case-insensitive filesystems.

Do not silently resolve ambiguous naming conflicts through arbitrary numbering.

### Output pattern

Use a configurable output pattern rather than separate overlapping file structure and filename casing settings.

Example patterns:
- `{componentName}.{ext}`
- `{componentName}/index.{ext}`
- `{sourceName}.{ext}`
- `{sourceName}/index.{ext}`
- `{kebabName}/index.{ext}`
- `{camelName}.{ext}`

Proposed supported placeholders:
- componentName: final component identifier.
- sourceName: original filename without extension.
- kebabName: kebab-case component name.
- camelName: camelCase component name.
- ext: jsx or tsx.

Finalize placeholder semantics during technical planning.

Default pattern: `{componentName}.{ext}`.

Use a shared deterministic pattern resolver.

Validate patterns and prevent:
- Unsupported placeholders.
- Executable expressions.
- Absolute paths within patterns.
- Directory traversal.
- Invalid filenames.
- Destination collisions.
- Escaping the intended output directory.

VS Code should provide simple structure and naming selects that generate the underlying pattern.

The UI should show an output preview and preserve valid custom patterns that cannot be represented by predefined selects.

Do not store redundant configuration values that can contradict the output pattern.

### Dimensions and geometry

Preserve original:
- Width.
- Height.
- ViewBox.
- Units.
- PreserveAspectRatio.
- Geometry.
- Meaningful SVG structure.

Do not automatically:
- Remove dimensions.
- Generate a synthetic viewBox.
- Convert dimensions to 1em.
- Enable SVGR icon mode.
- Add a custom size abstraction.

Native SVG props allow developers to override dimensions.

Provide appropriate diagnostics for missing or problematic geometry without silently inventing geometry.

### Colors

Preserve original color behavior, including:
- Literal colors.
- currentColor.
- none.
- CSS variables.
- Gradients.
- Opacity.
- Supported inline styles.

Do not automatically replace colors with currentColor.

Provide an optional project setting:

`generateColorProps: false`

When enabled:
- Generate color1, color2, color3 and subsequent props for distinct supported literal colors.
- Assign props deterministically based on first appearance.
- Reuse a prop for repeated equivalent colors where normalization is safe.
- Preserve original colors as default values.
- Do not expose custom color props as DOM attributes.
- Do not replace none, currentColor, CSS variables or internal URL references.
- Support relevant fill and stroke values.
- Evaluate gradient stop support during technical planning.

Developers may rename generated color props afterward.

Do not introduce semantic color naming heuristics or arbitrary color mapping configuration initially.

### Internal SVG IDs

Prevent conflicts when multiple instances of generated components appear on the same page.

Evaluate React useId for instance-specific internal IDs.

Generate ID isolation logic only when necessary.

Correctly preserve and rewrite supported references involving:
- Gradients.
- Masks.
- Clip paths.
- Filters.
- Patterns.
- Symbols.
- Internal href references.
- Accessibility references.
- Supported embedded CSS references.

Verify React 18 and React 19 behavior, SSR and hydration.

Do not use random values, global counters or unstable IDs.

Treat multiple independent React roots and their identifier prefixes according to React's documented behavior.

If a reference cannot be safely rewritten, reject unsupported conversion rather than produce incorrect output.

### Accessibility

Preserve supported original accessibility attributes and content.

Do not automatically generate title props, description props, aria-hidden, roles or labels.

Accessibility decisions that depend on usage context belong to the developer.

Native SVG attributes must remain available.

Preserve and correctly rewrite existing internal accessibility references where applicable.

## Security and validation

Security validation is independent of SVG optimization.

Use structured parsing rather than regular expressions as the primary validation mechanism.

Prefer strict validation and actionable errors over silently removing meaningful content.

The initial security policy should address:
- Script elements.
- Inline event handlers.
- Unsafe URL schemes.
- XML external entities and DTD handling.
- ForeignObject and embedded HTML.
- External resource references.
- Embedded raster images and data URLs.
- Embedded CSS.
- Internal references.
- Parser resource limits.
- Unsupported SVG features.

Reject scripts, inline event handlers, javascript URLs and foreignObject initially.

Disable external entity resolution.

External resources require explicit developer review; do not silently fetch or execute them.

Preserve supported safe embedded content only after validation.

Evaluate safe CSS transformation and isolation. Reject unsupported CSS when correctness or security cannot be guaranteed.

Do not execute SVG content during conversion or preview.

Do not provide a configuration option that disables core security checks.

Evaluate existing validation libraries before implementing a custom security mechanism.

Do not assume SVGR provides complete security validation.

Document the supported SVG subset, known limitations and security guarantees.

## Source removal and file safety

Source removal is a persistent project setting.

`removeSource: false`

When false, preserve original SVG files.

When true, remove each original SVG after its corresponding component has been successfully generated, validated and safely written.

Do not require repeated confirmation for every conversion.

The developer is fully responsible for existing SVG references and usages.

Do not implement:
- Source reference scanning.
- Automatic import migration.
- CSS reference migration.
- Persistent backups.
- Conversion history.
- Repeated source deletion confirmations.

Clearly document the consequences of enabling source removal.

Re Svg remains responsible for safe file operations.

Required guarantees:
- Validate source before conversion.
- Resolve and validate destination.
- Detect destination conflicts.
- Generate and validate JSX or TSX before writing.
- Safely publish the component.
- Remove source only after successful publication.
- Preserve source when conversion fails.
- Never silently overwrite existing components.
- If component generation succeeds but source removal fails, retain both files and report partial success.
- Account for source modification and destination creation races.
- Avoid deleting a source that changed during conversion.

Initially avoid explicit overwrite support because generated components are developer-owned.

## Single-file and batch conversion

Use one underlying conversion operation for all input modes.

Support:
- Single SVG file.
- Multiple selected SVG files.
- Directory conversion.
- Explicit recursive directory conversion.
- Custom output destination.
- Dry-run preview.

Do not require a centralized input directory.

Default destination is the source SVG's directory, combined with the configured output pattern.

For directory conversion with a custom destination, preserve relative directory hierarchy.

For multiple individually selected files, define deterministic destination resolution and collision behavior during technical planning.

Do not introduce flattening or glob support initially.

Detect destination collisions between selected inputs before writing files.

Treat individual conversions independently:
- Successful conversions remain successful.
- Failed conversions preserve their source files.
- Report successful, failed and partially successful operations.
- Do not roll back an entire batch because one file fails.

Define appropriate CLI exit codes and structured diagnostics.

Dry runs must not modify or delete files.

Conceptual CLI examples:
- `re-svg convert logo.svg`
- `re-svg convert logo.svg arrow.svg`
- `re-svg convert ./assets`
- `re-svg convert ./assets --recursive`
- `re-svg convert ./assets --output ./components`
- `re-svg convert ./assets --dry-run`

These are conceptual examples, not finalized commands.

CV6 must compare an additive icon-gen subcommand with an additional bin alias in re-svg-pack. Preserve legacy invocations and test packed resolution before choosing.

## React conversion configuration

Use a small, opinionated configuration surface.

A conceptual configuration is:

```json
{
  "react": {
    "language": "typescript",
    "componentNamePrefix": "",
    "componentNameSuffix": "",
    "componentDeclaration": "function",
    "exportStyle": "named",
    "outputPattern": "{componentName}.{ext}",
    "jsxRuntime": "automatic",
    "generateColorProps": false,
    "removeSource": false
  }
}
```

CV2 must compare a dedicated conversion key with a separate optional document. Preserve legacy react wrapper semantics. Support zero configuration and conversion-only settings without font initialization.

The field names and nesting are illustrative until technical planning is complete.

Do not expose configuration for every SVGR option.

Do not introduce separate settings for dimensions, automatic memoization, ref generation, accessibility generation or security bypasses.

Avoid duplicating formatting configuration already supported by established tools.

## Formatting and React compatibility

Generated code should respect existing project formatting conventions where practical.

Formatting priority:

1. Safely supported project Prettier configuration.

2. Supported EditorConfig rules.

3. Re Svg formatting defaults.

Do not automatically execute untrusted JavaScript configuration or formatting plugins.

Do not require Prettier to be installed in the consumer project.

Evaluate the minimum necessary formatting dependencies.

Do not automatically install or modify consumer dependencies.

Support:
- React 18.
- React 19.
- JavaScript.
- TypeScript.
- Automatic JSX runtime.
- Classic JSX runtime.
- SSR and hydration.
- Relevant Next.js environments.

Validate React Server Component compatibility where applicable rather than assuming every generated component works in every rendering environment.

Do not automatically add client directives.
