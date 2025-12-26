#!/usr/bin/env node
/**
 * Test Migration Script
 * 
 * This script helps migrate tests from the old structure to the new structure.
 * It moves files to the appropriate directories and updates imports.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = path.join(__dirname, '..');

// Migration mapping - where to move files from/to
const migrationMap = [
  // Model tests
  {
    pattern: /src\/models\/(.+)\.test\.ts$/,
    targetDir: 'tests/unit/models',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  },
  // Utils tests
  {
    pattern: /src\/utils\/(.+)\.test\.ts$/,
    targetDir: 'tests/unit/utils',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  },
  // Service tests
  {
    pattern: /src\/services\/(.+)\.test\.ts$/,
    targetDir: 'tests/unit/services',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  },
  // Middleware tests
  {
    pattern: /src\/test\/(.+Middleware)\.test\.ts$/,
    targetDir: 'tests/integration/middleware',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  },
  // Auth API tests
  {
    pattern: /src\/test\/(auth.*)\.test\.ts$/,
    targetDir: 'tests/integration/api',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  },
  // Other API tests
  {
    pattern: /src\/test\/(.+)\.test\.ts$/,
    targetDir: 'tests/integration/api',
    fileNameFn: (matches: RegExpMatchArray) => `${matches[1]}.test.ts`
  }
];

async function findTestFiles(): Promise<string[]> {
  // Find all test files in src directory
  const testFiles: string[] = [];
  
  async function scanDir(dir: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        await scanDir(fullPath);
      } else if (entry.name.endsWith('.test.ts')) {
        testFiles.push(fullPath);
      }
    }
  }
  
  await scanDir(path.join(rootDir, 'src'));
  return testFiles;
}

async function migrateTestFile(filePath: string): Promise<void> {
  const relativePath = path.relative(rootDir, filePath);
  let migrated = false;
  
  for (const migration of migrationMap) {
    const matches = relativePath.match(migration.pattern);
    if (matches) {
      const targetDir = path.join(rootDir, migration.targetDir);
      const fileName = migration.fileNameFn(matches);
      const targetPath = path.join(targetDir, fileName);
      
      // Create the target directory if it doesn't exist
      await fs.mkdir(targetDir, { recursive: true });
      
      // Read the file content
      const content = await fs.readFile(filePath, 'utf-8');
      
      // Write to the new location
      await fs.writeFile(targetPath, content);
      
      console.log(`✓ Migrated: ${relativePath} -> ${path.relative(rootDir, targetPath)}`);
      migrated = true;
      break;
    }
  }
  
  if (!migrated) {
    console.log(`⚠ No migration rule for: ${relativePath}`);
  }
}

async function main(): Promise<void> {
  try {
    console.log('Test Migration Script - Finding test files...');
    
    const testFiles = await findTestFiles();
    console.log(`Found ${testFiles.length} test files to migrate.`);
    
    for (const filePath of testFiles) {
      await migrateTestFile(filePath);
    }
    
    console.log('Migration complete!');
    console.log('');
    console.log('Next steps:');
    console.log('1. Update imports in the migrated files');
    console.log('2. Replace direct model instantiation with factory functions');
    console.log('3. Run tests to verify everything works');
  } catch (error) {
    console.error('Error during migration:', error);
    process.exit(1);
  }
}

main();
