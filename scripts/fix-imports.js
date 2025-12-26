#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Function to recursively find all .js files in dist/src
function findJsFiles(dir) {
  const files = [];
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);
    
    if (stat.isDirectory()) {
      files.push(...findJsFiles(fullPath));
    } else if (item.endsWith('.js')) {
      files.push(fullPath);
    }
  }
  
  return files;
}

// Function to fix imports in a file
function fixImportsInFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let modified = false;
  
  // Fix relative imports that don't have .js extension
  const importRegex = /import\s+.*?\s+from\s+['"](\.\.?\/[^'"]*?)['"]/g;
  
  content = content.replace(importRegex, (match, importPath) => {
    if (!importPath.endsWith('.js') && !importPath.endsWith('.json')) {
      modified = true;
      return match.replace(importPath, importPath + '.js');
    }
    return match;
  });
  
  if (modified) {
    fs.writeFileSync(filePath, content);
    console.log(`Fixed imports in: ${path.relative(process.cwd(), filePath)}`);
  }
}

// Main execution
const distPath = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(distPath)) {
  console.error('❌ dist directory not found');
  process.exit(1);
}

console.log('🔧 Fixing import extensions in compiled JavaScript files...');

const jsFiles = findJsFiles(distPath);
let fixedCount = 0;

for (const file of jsFiles) {
  try {
    fixImportsInFile(file);
    fixedCount++;
  } catch (error) {
    console.error(`Error processing ${file}:`, error.message);
  }
}

console.log(`✅ Fixed imports in ${fixedCount} files`);
console.log('📦 Import fixes complete');