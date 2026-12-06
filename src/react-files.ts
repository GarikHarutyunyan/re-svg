import { promises as fs } from 'fs';
import { dirname, extname, isAbsolute, join, relative, sep } from 'path';

function importPath(componentPath: string, assetPath: string): string {
  const specifier = relative(dirname(componentPath), assetPath);
  if (isAbsolute(specifier)) {
    throw new Error('The React component and generated assets must be on the same filesystem volume.');
  }
  const portable = specifier.split(sep).join('/');
  return portable.startsWith('../') ? portable : `./${portable}`;
}

export function createReactFiles(
  componentPath: string,
  outputDir: string,
  fontFamily: string,
  codepoints: Readonly<Record<string, number>>,
  componentName: string
) {
  if (!/^[A-Z][\w$]*$/.test(componentName) || componentName === 'IconName') {
    throw new Error('The React component name must be a PascalCase identifier other than IconName.');
  }
  const extension = extname(componentPath);
  if (extension !== '.tsx' && extension !== '.jsx') {
    throw new Error('The React component path must end in .tsx or .jsx.');
  }
  const typescript = extension === '.tsx';
  const iconNames = new Map<string, string>();

  for (const id of Object.keys(codepoints)) {
    const words = id.match(/[\p{ID_Start}\p{Decimal_Number}]+/gu) ?? [];
    const pascalCase = words.map(word => word.replace(/^./u, letter => letter.toUpperCase())).join('');
    const key = /^\p{ID_Start}/u.test(pascalCase)
      ? pascalCase
      : `Icon${pascalCase || Array.from(id, char => char.codePointAt(0)!.toString(16)).join('_') || 'Empty'}`;
    const previous = iconNames.get(key);

    if (previous !== undefined) {
      throw new Error(`Icon IDs "${previous}" and "${id}" both produce the generated name "${key}". Rename one SVG.`);
    }
    iconNames.set(key, id);
  }

  const dataBase = join(outputDir, `${fontFamily}.icon-data`);
  const dataPath = `${dataBase}.${typescript ? 'ts' : 'js'}`;
  const cssImport = JSON.stringify(importPath(componentPath, join(outputDir, `${fontFamily}.css`)));
  const dataImport = JSON.stringify(importPath(componentPath, `${dataBase}.js`));
  const names = JSON.stringify(Object.fromEntries(iconNames), null, 2);
  const data = [
    '// Regenerate this file with icon-gen.',
    `export const IconName = Object.freeze(${names}${typescript ? ' as const' : ''});`,
    `export const codepoints = ${JSON.stringify(codepoints, null, 2)};`,
    `export const fontFamily = ${JSON.stringify(fontFamily)};`,
    ''
  ].join('\n');

  const renderer = componentName === 'ReIcon' ? 'ReIconRenderer' : 'ReIcon';
  const localName = componentName === 'React' ? 'LocalIcon' : componentName;
  const declaration = localName === componentName ? 'export function' : 'function';
  const component = [
    '// This file belongs to your app and is safe to edit.',
    '// icon-gen preserves it at the configured component path and regenerates the font data separately.',
    '// Renaming or moving this file leaves that path empty, so the next run creates a new component there.',
    '// To keep using a moved file, update the configured component path and its relative CSS and data imports.',
    '// Changing the configured component name only affects a new scaffold. Rename existing exports in this file.',
    "import * as React from 'react';",
    typescript
      ? `import { Icon as ${renderer}, type IconProps as BaseIconProps } from 're-svg-pack/react';`
      : `import { Icon as ${renderer} } from 're-svg-pack/react';`,
    `import { IconName, codepoints, fontFamily } from ${dataImport};`,
    `import ${cssImport};`,
    '',
    'export { IconName };',
    '',
    ...(typescript ? [
      'export interface IconProps extends Omit<BaseIconProps, "iconName" | "codepoints" | "fontFamily"> {',
      '  iconName: (typeof IconName)[keyof typeof IconName];',
      '}',
      ''
    ] : []),
    typescript
      ? `${declaration} ${localName}(props: IconProps): React.ReactElement {`
      : `${declaration} ${localName}(props) {`,
    `  return <${renderer} {...props} codepoints={codepoints} fontFamily={fontFamily} />;`,
    '}',
    ...(localName === componentName ? [] : ['', `export { ${localName} as ${componentName} };`]),
    ''
  ].join('\n');

  return { dataPath, data, component };
}

export async function writeReactFiles(
  componentPath: string,
  { dataPath, data, component }: ReturnType<typeof createReactFiles>
): Promise<void> {
  await fs.mkdir(dirname(componentPath), { recursive: true });
  await fs.writeFile(dataPath, data);
  try {
    await fs.writeFile(componentPath, component, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await fs.stat(componentPath)).isFile()) {
      throw error;
    }
  }
}