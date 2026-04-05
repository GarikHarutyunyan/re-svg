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
    .command('generate')
    .alias('gen')
    .description('Generate icon font from SVG directory')
    .requiredOption('-i, --input <path>', 'Input directory containing SVG files')
    .requiredOption('-o, --output <path>', 'Output directory for generated fonts')
    .option('-n, --name <name>', 'Font family name', 're-svg-icons')
    .option('-f, --formats <formats>', 'Comma-separated font formats (woff2,woff,ttf,eot)', 'woff2,woff,ttf')
    .option('--fonts-url <url>', 'CSS font URL path', '/fonts')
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
          fontsUrl: options.fontsUrl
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

  // Also support non-subcommand syntax: icon-gen --input ... --output ...
  program
    .requiredOption('-i, --input <path>', 'Input directory containing SVG files')
    .requiredOption('-o, --output <path>', 'Output directory for generated fonts')
    .option('-n, --name <name>', 'Font family name', 're-svg-icons')
    .option('-f, --formats <formats>', 'Comma-separated font formats (woff2,woff,ttf,eot)', 'woff2,woff,ttf')
    .option('--fonts-url <url>', 'CSS font URL path', '/fonts')
    .action(async (options) => {
      // Skip if this is the 'generate' subcommand
      if (process.argv[2] === 'generate' || process.argv[2] === 'gen') {
        return;
      }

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
          fontsUrl: options.fontsUrl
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
