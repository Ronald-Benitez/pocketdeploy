#!/usr/bin/env node
'use strict';

const { main } = require('../src/cli');

main(['mcp', ...process.argv.slice(2)]).catch((error) => {
  process.stderr.write(`ERROR ${error.message}\n`);
  process.exitCode = 1;
});
