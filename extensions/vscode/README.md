# Re Svg

Find icons in your project's generated font and copy the exact name or React
snippet you need. The gallery reads existing assets and leaves project files unchanged.

![Seven generated icons in the VS Code gallery with JSX copy confirmation](assets/gallery.png)

## Open the gallery

1. Open the local folder containing `re-svg.config.json` and generated assets.
2. Open the Command Palette and run **Re Svg: Open Icon Gallery**.
3. Choose the project if the workspace contains several configurations. VS Code remembers your choice for this workspace.

Use **Re Svg: Select Project** to switch projects. Changing the active file keeps the same gallery open.
4. Search by any part of an icon ID. Select an icon to copy it.

![Searching for bo returns bolt and bookmark. Selecting bookmark copies its JSX.](assets/search.png)

## Copy formats

The project setting `gallery.copyOnClick` controls what goes on the clipboard.

| Setting | Example for the check icon |
| --- | --- |
| `name` (default) | `check` |
| `constant` | `IconName.Check` |
| `component` | `<Icon iconName={IconName.Check} />` |

React snippets use the project's configured component name. If the required
React exports are unavailable, the gallery copies the ID.

## Refresh after generation

Run your project's usual icon generation command outside VS Code's gallery.
Choose **Refresh** to reload the icons and keep your filter. If a font is missing
or stale, regenerate the assets and retry. The gallery checks the font against
the saved metadata before displaying it.

## Compatibility

| Requirement | Preview 0.1.0 |
| --- | --- |
| Editor | VS Code desktop 1.95 or later |
| Tested assets | [re-svg-pack 1.0.0](https://www.npmjs.com/package/re-svg-pack/v/1.0.0) |
| Workspace | Local folders, with config and generated assets inside the workspace |
| Node.js | No external Node.js installation required for browsing |

The preview never runs project scripts, installs packages or starts a server.
Use the project CLI for setup, generation and changes to your icon set.

[Report a problem](https://github.com/GarikHarutyunyan/re-svg/issues)
