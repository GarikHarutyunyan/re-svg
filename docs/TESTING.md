# Verification by change

## Task checks

Use existing Node tests and fixtures for changed behavior and regressions. Select matching compiled tests under dist/test-runtime after compilation. For documentation check links, references and scope.

## Integration checks

Exercise affected boundaries using the scenarios below. Select relevant cases for each change. Follow all mandatory [PR checks](../CODE_GUIDELINES.md) before opening or updating a PR.

## Release checks

Apply the full acceptance criteria for the target release and [product release procedure](../RELEASING.md). For npm distribution run npm run test:pack and verify the packed consumer. The conversion matrix applies to conversion release verification.

## Integration scenarios

- Font changes need mapping, wrapper preservation, CLI and gallery regressions. For writes use separate processes, disposable projects and failure injection at each publication boundary. Verify disk contents after restart.
- Gallery changes need browser keyboard, copy, import and focus checks. For playground work use the [manual checklist](archive/History.md#manual-playground-checklist--dev1dev3) with current scripts.
- Extension changes start with test/vscode-*.test.ts and npm run build:vscode. Verify host edits, undo, trust, cancellation and recovery in a packaged preview. Record OS, versions and observed results.

## Testing and quality standards

Reuse existing testing infrastructure wherever practical.

Introduce new testing dependencies only when justified.

Evaluate React Testing Library for component behavior and Playwright for representative browser-based verification.

Do not introduce a new test runner solely for consistency with unrelated projects.

Maintain reusable SVG fixtures covering:
- Simple icons.
- Multicolor logos.
- Complex illustrations.
- Gradients.
- Masks.
- Clip paths.
- Filters.
- Internal references.
- Embedded styles.
- Missing dimensions.
- Invalid SVGs.
- Malicious SVGs.
- Unsupported SVG features.

Testing layers should include:
- Unit tests for naming, configuration, patterns, colors and validation.
- Transformation tests for JSX and TSX output.
- Integration tests for CLI, batch conversion and file safety.
- Browser rendering and visual regression tests.
- Multiple-instance ID isolation tests.
- SSR and hydration tests.
- React compatibility tests.
- VS Code integration tests.
- Existing font workflow regression tests.

Visual comparisons should use representative fixtures and reasonable pixel-difference tolerances.

Avoid arbitrary coverage percentages as the primary quality metric.

Define observable release acceptance criteria.

Measure:
- Single-file conversion time.
- Batch conversion time for representative workloads, including 10, 100 and 1,000 SVGs.
- Memory consumption.
- CLI startup overhead.
- Dependency and installation footprint.

Do not introduce worker threads, persistent caches or parallel processing architecture without measurements demonstrating a meaningful benefit.

Compile both syntax variants across declaration and export choices. Render repeated fixtures under both React majors and runtimes, hydrate server markup and check references, native overrides and independent roots with prefixes. Exercise Next.js server and client consumers and document unsupported contexts. Build again after removing generator packages.

Compare validated sources and components at controlled sizes on the same browser. Record justified pixel tolerances and inspect differences. Reject unsafe cases before rendering. Require zero unexpected writes, broken references, hydration errors or unexplained visual regressions. Record machine, versions, fixture mix and repeated cold and warm timings. Compare font-only startup with the preceding package.
