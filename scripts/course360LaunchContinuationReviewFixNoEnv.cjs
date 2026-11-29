// Build-only safeguard: Vite must not load any project/local environment files.
// Inherited environment files remain byte-identical; no secret content is read.
const fs = require('node:fs');
const path = require('node:path');
const denied = input => {
  if (typeof input !== 'string' && !Buffer.isBuffer(input) && !(input instanceof URL)) return false;
  const name = path.basename(input instanceof URL ? input.pathname : String(input));
  return name === '.env' || name.startsWith('.env.');
};
const missing = () => { const error = new Error('Environment file unavailable during isolated corrective build'); error.code = 'ENOENT'; throw error; };
for (const name of ['existsSync']) {
  const original = fs[name];
  fs[name] = function(input, ...args) { return denied(input) ? false : original.call(this, input, ...args); };
}
for (const name of ['statSync', 'lstatSync', 'readFileSync', 'openSync']) {
  const original = fs[name];
  fs[name] = function(input, ...args) { if (denied(input)) return missing(); return original.call(this, input, ...args); };
}
for (const name of ['stat', 'lstat', 'readFile', 'open', 'access']) {
  const original = fs.promises[name];
  fs.promises[name] = async function(input, ...args) { if (denied(input)) return missing(); return original.call(this, input, ...args); };
}
