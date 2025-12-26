import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function checkModule() {
  // Check if the file exists
  const authGooglePath = path.resolve(__dirname, './dist/controllers/authGoogle.js');
  const exists = fs.existsSync(authGooglePath);
  console.log('File exists at', authGooglePath, ':', exists);

  // List all files in the controllers directory
  const controllersDir = path.resolve(__dirname, './dist/controllers');
  console.log('Files in controllers directory:');
  const files = fs.readdirSync(controllersDir);
  console.log(files);

  // Try to import the file
  try {
    const authGoogle = await import('./dist/controllers/authGoogle.js');
    console.log('Successfully imported authGoogle:', Object.keys(authGoogle));
  } catch (err: any) {
    console.error('Error importing authGoogle:', err.message);
    console.error(err);
  }
}

checkModule();
