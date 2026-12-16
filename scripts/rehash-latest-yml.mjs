// After the installer is code-signed its bytes change, so the hash electron-builder wrote
// into latest.yml no longer matches. The updater would then refuse the download.
// Usage: node scripts/rehash-latest-yml.mjs release/latest.yml release/Baton-Setup.exe
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const [ymlPath, exePath] = process.argv.slice(2);
if (!ymlPath || !exePath) throw new Error('usage: rehash-latest-yml.mjs <latest.yml> <installer.exe>');
const sha512 = createHash('sha512').update(readFileSync(exePath)).digest('base64');
const size = statSync(exePath).size;
const name = basename(exePath);
let yml = readFileSync(ymlPath, 'utf8');
if (!yml.includes(name)) throw new Error(`${ymlPath} does not mention ${name}`);
yml = yml.replace(/^(\s*sha512:\s*).+$/gm, `$1${sha512}`).replace(/^(\s*size:\s*)\d+$/gm, `$1${size}`);
writeFileSync(ymlPath, yml);
console.log(`latest.yml now matches ${name}: ${size} bytes`);
