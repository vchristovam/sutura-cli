import {existsSync, readdirSync} from 'node:fs'
import {defaultInput} from '../demo.js'
import {standalone} from '../operations/index.js'
import {operations, validate} from './model.js'
import {checks, type Entry} from './pipeline.js'

const slug = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const reserved = new Set([
  'constructor',
  'prototype',
  'approval',
  'permissions',
  'backend',
  'fixture',
  'apply',
  'json',
  'stdin',
])

export function validateRegistry(entries: Entry[]) {
  const commands = new Set(['catalog', 'help', 'version'])
  for (const entry of entries) {
    for (const command of new Set([entry.name, entry.id])) {
      if (
        !command.split(' ').every(word => slug.test(word)) ||
        [...commands].some(
          existing =>
            existing === command || existing.startsWith(command + ' ') || command.startsWith(existing + ' '),
        )
      ) {
        throw Error('Invalid or conflicting command: ' + command)
      }
      commands.add(command)
    }
    const names = new Set<string>()
    let optional = false
    for (const field of entry.inputs) {
      if (
        !/^[a-z][a-zA-Z0-9]*$/.test(field.name) ||
        reserved.has(field.name) ||
        (field.format && ['accountRef', 'cnpj', 'ticketRef', 'bookingContext'].includes(field.name)) ||
        names.has(field.name) ||
        !field.description.trim() ||
        (optional && field.required)
      ) {
        throw Error('Invalid argument in ' + entry.name)
      }
      optional = !field.required
      names.add(field.name)
    }
    if (
      !entry.title.trim() ||
      !entry.purpose.trim() ||
      !entry.domain.trim() ||
      entry.checks.some(id => !checks.includes(id)) ||
      entry.effects.some(id => !operations.includes(id)) ||
      !Object.hasOwn(entry.fixtures, entry.defaultFixture)
    )
      throw Error('Invalid pipeline: ' + entry.name)
    for (const [name, fixture] of Object.entries(entry.fixtures)) {
      if (!slug.test(name)) throw Error('Invalid fixture in ' + entry.name)
      validate(entry, fixture.input ?? {})
      validate(entry, defaultInput(entry, name))
    }
  }
  return entries
}

async function discover() {
  const root = new URL('../pipelines/', import.meta.url)
  const extension = import.meta.url.endsWith('.ts') ? 'ts' : 'js'
  const pipelines: Entry[] = []
  if (existsSync(root)) {
    const folders = readdirSync(root, {withFileTypes: true})
      .filter(item => item.isDirectory())
      .map(item => item.name)
    for (const folder of folders.sort()) {
      if (!slug.test(folder)) throw Error('Invalid pipeline folder: ' + folder)
      const module: unknown = await import(new URL(folder + '/index.' + extension, root).href)
      if (!module || typeof module !== 'object' || !('default' in module)) {
        throw Error('Expected a default pipeline for ' + folder)
      }
      const entry = module.default as Entry
      if (entry?.kind !== 'workflow' || entry.name !== folder || typeof entry.decide !== 'function') {
        throw Error('Expected a matching default pipeline for ' + folder)
      }
      pipelines.push(entry)
    }
  }
  return validateRegistry([...pipelines, ...standalone])
}

export const catalog = await discover()
