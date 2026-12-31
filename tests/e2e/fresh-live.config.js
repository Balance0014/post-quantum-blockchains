// The tests one version wrote or changed, against the published site (live-smoke.yml, job "fresh"); playwright.config.js runs only live.spec.js there.
const c = require('./playwright.config.js');
module.exports = { ...c, testMatch: /\.spec\.js$/, timeout: 240000 };
