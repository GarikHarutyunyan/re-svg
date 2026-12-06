#!/usr/bin/env node

import { program } from 'commander';
import { version } from '../package.json';
import { generateIconFont } from './index';

async function main() {
  program
    .name('icon-gen')
    .description('Generate icon fonts from SVG files')
    .version(version);

  program
    .requiredOption('-i, --input <path>', 'Input directory containing SVG files')
    .requiredOption('-o, --output <path>', 'Output directory for generated fonts')
    .option('-n, --name <name>', 'Font family name', 're-svg-icons')
    .option('-f, --formats <formats>', 'Comma-separated font formats (woff2,woff,ttf,eot)', 'woff2,woff,ttf,eot')
    .option('--fonts-url <url>', 'CSS font URL path', '')
    .option('--react-component <path>', 'Create a .tsx or .jsx Icon component if missing')
    .action(async (options) => {
      try {
        const fontTypes = options.formats.split(',').map((f: string) => f.trim());

        console.log(`Generating icon font from: ${options.input}`);
        console.log(`Output directory: ${options.output}`);
        console.log(`Font name: ${options.name}`);
        console.log(`Formats: ${fontTypes.join(', ')}`);

        await generateIconFont({
          inputDir: options.input,
          outputDir: options.output,
          name: options.name,
          fontTypes,
          fontsUrl: options.fontsUrl,
          reactComponent: options.reactComponent
        });

        console.log('✓ Icon font generated successfully!');
      } catch (error) {
        if (error instanceof Error) {
          console.error('✗ Error:', error.message);
        } else {
          console.error('✗ Unknown error occurred');
        }
        process.exit(1);
      }
    });

  program.parse(process.argv);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
