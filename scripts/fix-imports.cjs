const fs = require('fs');
const path = require('path');

function walk(dir) {
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) files.push(...walk(full));
    else if (stat.isFile() && full.endsWith('.js')) files.push(full);
  }
  return files;
}

function fixFile(file) {
  let s = fs.readFileSync(file, 'utf8');
  s = s.replace(/(from\s+['"])((?:\.\.?\/?[^'"\n]+?))(\s*['"])/g, (m, p1, rel, p3) => {
    if (/\.(js|json|mjs|cjs|ts|d\.ts)$/.test(rel)) return p1 + rel + p3;
    return p1 + rel + '.js' + p3;
  });
  fs.writeFileSync(file, s, 'utf8');
}

function main() {
  const root = path.resolve(__dirname, '..', 'dist', 'src');
  if (!fs.existsSync(root)) return;
  const files = walk(root);
  for (const f of files) {
    fixFile(f);
  }
  console.log('Fixed import specifiers in', files.length, 'files');
}

main();
