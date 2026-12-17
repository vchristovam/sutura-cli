import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import pkg from '../package.json' with {type: 'json'}
import lock from '../package-lock.json' with {type: 'json'}

const root = lock.packages['']
assert.equal(lock.version, pkg.version, 'Lockfile version differs from package.json')
assert.equal(root.version, pkg.version, 'Root package version is stale in package-lock.json')
assert.deepEqual(root.bin, pkg.bin, 'CLI executable mappings differ from package-lock.json')

const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
const headings = [...changelog.matchAll(/^## (.+)$/gm)].map(match => match[1].trim())
assert.equal(headings[0], pkg.version, 'The newest changelog section must match package.json')
assert.equal(new Set(headings).size, headings.length, 'Duplicate version in CHANGELOG.md')
console.log(`Verified ${pkg.name} ${pkg.version} in the manifest, lockfile and changelog.`)
