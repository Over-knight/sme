#!/usr/bin/env node
/**
 * Test Summary Utility
 *
 * This script analyzes test results and provides clear summaries for CI.
 * It provides insights into test coverage and execution by test category.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Paths
const rootDir = path.join(__dirname, '..');
const coverageReportPath = path.join(rootDir, 'coverage', 'coverage-final.json');
const unitCoveragePath = path.join(rootDir, 'coverage', 'unit', 'coverage-final.json');
const integrationCoveragePath = path.join(rootDir, 'coverage', 'integration', 'coverage-final.json');

interface CoverageData {
  [key: string]: {
    path: string;
    statementMap: Record<string, any>;
    fnMap: Record<string, any>;
    branchMap: Record<string, any>;
    s: Record<string, number>;
    f: Record<string, number>;
    b: Record<string, number[]>;
  };
}

interface CoverageSummary {
  files: number;
  statements: {
    covered: number;
    total: number;
    percentage: number;
  };
  functions: {
    covered: number;
    total: number;
    percentage: number;
  };
  branches: {
    covered: number;
    total: number;
    percentage: number;
  };
}

// Calculate coverage statistics
function calculateCoverage(data: CoverageData): CoverageSummary {
  let statements = { covered: 0, total: 0 };
  let functions = { covered: 0, total: 0 };
  let branches = { covered: 0, total: 0 };
  
  Object.values(data).forEach(fileData => {
    // Statements
    statements.total += Object.keys(fileData.statementMap).length;
    statements.covered += Object.values(fileData.s).filter(v => v > 0).length;
    
    // Functions
    functions.total += Object.keys(fileData.fnMap).length;
    functions.covered += Object.values(fileData.f).filter(v => v > 0).length;
    
    // Branches
    branches.total += Object.values(fileData.branchMap).reduce((acc, branch) => {
      return acc + (branch.locations ? branch.locations.length : 0);
    }, 0);
    
    branches.covered += Object.entries(fileData.b).reduce((acc, [_, hits]) => {
      return acc + hits.filter(h => h > 0).length;
    }, 0);
  });
  
  return {
    files: Object.keys(data).length,
    statements: {
      ...statements,
      percentage: statements.total ? (statements.covered / statements.total) * 100 : 0
    },
    functions: {
      ...functions,
      percentage: functions.total ? (functions.covered / functions.total) * 100 : 0
    },
    branches: {
      ...branches,
      percentage: branches.total ? (branches.covered / branches.total) * 100 : 0
    }
  };
}

// Format percentage for display
function formatPercentage(percentage: number): string {
  const formattedValue = percentage.toFixed(2);
  if (percentage >= 80) {
    return `\x1b[32m${formattedValue}%\x1b[0m`; // Green
  } else if (percentage >= 60) {
    return `\x1b[33m${formattedValue}%\x1b[0m`; // Yellow
  } else {
    return `\x1b[31m${formattedValue}%\x1b[0m`; // Red
  }
}

// Print coverage summary
function printCoverageSummary(title: string, summary: CoverageSummary): void {
  console.log(`\n${title}:`);
  console.log(`Files tested: ${summary.files}`);
  console.log(`Statement coverage: ${formatPercentage(summary.statements.percentage)} (${summary.statements.covered}/${summary.statements.total})`);
  console.log(`Function coverage: ${formatPercentage(summary.functions.percentage)} (${summary.functions.covered}/${summary.functions.total})`);
  console.log(`Branch coverage: ${formatPercentage(summary.branches.percentage)} (${summary.branches.covered}/${summary.branches.total})`);
}

async function readCoverageIfExists(path: string): Promise<CoverageData | null> {
  try {
    const data = await fs.readFile(path, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    return null;
  }
}

async function main(): Promise<void> {
  console.log('Analyzing test results...');
  
  try {
    // Check if coverage reports exist
    const coverageData = await readCoverageIfExists(coverageReportPath);
    const unitCoverageData = await readCoverageIfExists(unitCoveragePath);
    const integrationCoverageData = await readCoverageIfExists(integrationCoveragePath);
    
    if (!coverageData && !unitCoverageData && !integrationCoverageData) {
      console.error('❌ No coverage reports found. Make sure tests are running properly.');
      process.exit(1);
    }
    
    // Calculate and print summaries
    if (coverageData) {
      const summary = calculateCoverage(coverageData);
      printCoverageSummary('Overall Test Coverage', summary);
    }
    
    if (unitCoverageData) {
      const summary = calculateCoverage(unitCoverageData);
      printCoverageSummary('Unit Test Coverage', summary);
    }
    
    if (integrationCoverageData) {
      const summary = calculateCoverage(integrationCoverageData);
      printCoverageSummary('Integration Test Coverage', summary);
    }
    
    // Check skipped tests
    console.log('\nChecking for skipped tests...');
    const testFiles = await findTestFiles();
    let skippedTests = 0;
    
    for (const file of testFiles) {
      const content = await fs.readFile(file, 'utf8');
      const skipMatches = content.match(/it\.skip|describe\.skip|test\.skip/g);
      if (skipMatches) {
        skippedTests += skipMatches.length;
        console.log(`⚠️ ${path.relative(rootDir, file)} has ${skipMatches.length} skipped tests`);
      }
    }
    
    if (skippedTests === 0) {
      console.log('✅ No skipped tests found');
    } else {
      console.log(`⚠️ Total skipped tests: ${skippedTests}`);
    }
    
  } catch (error) {
    console.error('Error analyzing test results:', error);
    process.exit(1);
  }
}

async function findTestFiles(): Promise<string[]> {
  // Find all test files in the test directory
  const testFiles: string[] = [];
  
  async function scanDir(dir: string): Promise<void> {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isDirectory()) {
          await scanDir(fullPath);
        } else if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.spec.ts')) {
          testFiles.push(fullPath);
        }
      }
    } catch (err) {
      // Directory might not exist, ignore
    }
  }
  
  await scanDir(path.join(rootDir, 'src'));
  await scanDir(path.join(rootDir, 'tests'));
  return testFiles;
}

main();
