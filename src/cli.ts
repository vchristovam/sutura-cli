#!/usr/bin/env node
// oclif reads this at import time and can log unvalidated arguments verbatim.
delete process.env.CLI_FLAGS_DEBUG
const {dispatch} = await import('./commands/support.js')

process.exitCode = await dispatch(process.argv.slice(2))
