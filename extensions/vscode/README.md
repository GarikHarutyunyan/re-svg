# Re Svg

Browse your project's icons and copy names or React snippets without leaving your code. In a trusted workspace, you can also set up a project, edit settings, import SVGs and regenerate the icon font.

## Start a project

Select **Re Svg** in the Activity Bar and choose **Set Up Project**. Choose an app in the workspace, then select React TypeScript, React JavaScript or font only. Review the folders and proposed changes. The extension asks before installing `re-svg-pack@1.0.0` and preserves existing configuration and React wrappers.

If installation is needed and the selected folder has no `package.json`, setup asks before creating a private one there. Cancel to leave the folder unchanged.

Setup generates icons from existing SVGs. If the source folder is empty, select files for review. You can cancel and use **Add SVGs** later.

![Sidebar with copy preferences and the compact gallery](assets/sidebar.png)

![Seven generated icons in the VS Code gallery with JSX copy confirmation](assets/gallery.png)

## Open the gallery

1. Open the local folder containing `re-svg.config.json` and generated assets.
2. Select **Re Svg** in the Activity Bar or run **Re Svg: Open Icon Gallery** from the Command Palette.
3. Choose a project if prompted. VS Code remembers your choice for this workspace.
4. Search by any part of an icon ID. Click an icon or focus it and press Enter to copy it.

**Open Full Gallery** keeps your search in a single editor tab. The sidebar grid collapses while that tab is visible, including in split editors. Return to your code to see the grid again.

Use **Select Project** to switch projects. Changing the active file keeps the same project selected.

![Searching for bo returns bolt and bookmark. Selecting bookmark copies its JSX.](assets/search.png)

## Copy formats

Changing **Copy on click** in the sidebar immediately saves `gallery.copyOnClick` in the selected project's `re-svg.config.json`. Use **Settings** for advanced changes. Save or reload any draft before switching projects. If another editor changed the file, the sidebar reloads the current copy format. Review it before trying again. In advanced settings, use **Reload from disk** to discard your draft and load the current file.

| Setting | Example for the check icon |
| --- | --- |
| `name` (default) | `check` |
| `constant` | `IconName.Check` |
| `component` | `<Icon iconName={IconName.Check} />` |

React snippets use the project's configured component name. If the required
React exports are unavailable, the gallery copies the ID.

## Add and regenerate icons

Choose **Add SVGs**, drop files onto the gallery, or use **Re Svg: Add SVGs** in Explorer. Review the destination, filenames and icon IDs. Rename or remove conflicts before choosing **Import SVGs**. Each batch supports up to 100 files and 4 MB.

Import runs the project's generator once. If generation fails, the extension removes unchanged files added by this import and reports any files it preserved. If another save prevents recovery at the original filename, the error gives the path of the preserved recovery file. Use **Review again** after correcting a problem to recheck the same batch before approving it. If generation succeeded but the gallery failed to load, use **Refresh** to retry without importing again.

Use **Generate Icons** after editing source SVGs or generation settings. Once generation starts, let it finish so it can release its locks. **Refresh** reads the generated assets and sidebar copy preference and keeps your current search.

## Compatibility

| Requirement | Preview |
| --- | --- |
| Editor | VS Code desktop 1.95 or later |
| Tested assets | [re-svg-pack 1.0.0](https://www.npmjs.com/package/re-svg-pack/v/1.0.0) |
| Workspace | Local folders, with config and generated assets inside the workspace |
| Node.js | Node.js 22 or later for generation. Browsing works without Node.js. |

Restricted Mode supports browsing and copying only. Generation runs the local package in your trusted workspace. Setup supports npm, pnpm, Yarn and Bun with a local `node_modules` installation. Projects using React presets also need React and a compatible bundler.

[Report a problem](https://github.com/GarikHarutyunyan/re-svg/issues)
