import {existsSync, readdirSync} from 'node:fs'
import {defaultInput} from '../demo.js'
import {standalone} from '../operations/index.js'
import {fieldOptions, fieldType, operations, isProtectedField, validate, type Argument} from './model.js'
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

function displayText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)
}

function validDefinition(field: Argument) {
  const type = fieldType(field)
  if (
    (Object.getPrototypeOf(field) !== Object.prototype && Object.getPrototypeOf(field) !== null) ||
    (field.type !== undefined && !['string', 'enum', 'multiselect', 'boolean'].includes(field.type)) ||
    (field.format !== undefined && field.format !== 'whole-units') ||
    (field.validate !== undefined && typeof field.validate !== 'function') ||
    (field.choices !== undefined && (!Array.isArray(field.choices) || field.type !== undefined)) ||
    (field.options !== undefined && (!Array.isArray(field.options) || field.choices !== undefined)) ||
    (field.format && (type !== 'string' || field.name === 'bookingContext' || isProtectedField(field.name)))
  )
    return false
  if (type === 'string') return field.options === undefined
  if (isProtectedField(field.name)) return false
  if (type === 'boolean') return field.options === undefined && field.name !== 'bookingContext'
  const options = fieldOptions(field)
  if (!options?.length) return false
  const values = new Set<string>()
  const labels = new Set<string>()
  for (const option of options) {
    if (
      !option ||
      typeof option !== 'object' ||
      (Object.getPrototypeOf(option) !== Object.prototype && Object.getPrototypeOf(option) !== null) ||
      !Object.hasOwn(option, 'value') ||
      !Object.hasOwn(option, 'label') ||
      Object.keys(option).some(key => !['value', 'label', 'description'].includes(key)) ||
      typeof option.value !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(option.value) ||
      !displayText(option.label) ||
      (option.description !== undefined && !displayText(option.description)) ||
      values.has(option.value) ||
      labels.has(option.label.trim()) ||
      (field.name === 'bookingContext' && (type !== 'enum' || !['DESK-A', 'DESK-B'].includes(option.value)))
    )
      return false
    values.add(option.value)
    labels.add(option.label.trim())
  }
  return true
}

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
        typeof field.name !== 'string' ||
        !/^[a-z][a-zA-Z0-9]*$/.test(field.name) ||
        Object.hasOwn(Object.prototype, field.name) ||
        reserved.has(field.name) ||
        !validDefinition(field) ||
        typeof field.required !== 'boolean' ||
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
      if (fixture.input !== undefined) {
        if (Object.values(fixture.input).some(value => typeof value !== 'string'))
          throw Error('Invalid fixture input')
        validate(entry, fixture.input)
      }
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
