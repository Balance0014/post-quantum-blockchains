// The listing rule for the tests that read data/chains.json directly: scripts/listing.py decides (BLOCKING); this reads the same line,
// so there is one rule. A chain whose `missing` has nothing blocking is listed whatever its status says.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../scripts/listing.py'), 'utf8');
const BLOCKING = [...src.match(/BLOCKING = \(([^)]*)\)/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const isListed = (c) => !c.listing || c.listing.status !== 'watch' || !(c.listing.missing || []).some((k) => BLOCKING.includes(k));
module.exports = { BLOCKING, isListed };
