import {catalog} from './core/registry.js'
import {envelope} from './core/execution.js'
import {outcome} from './core/model.js'

export * from './core/model.js'
export * from './core/registry.js'
export * from './core/pipeline.js'
export * from './core/execution.js'
export * from './operations/decisions.js'
export * from './demo.js'

export function listCatalog(entries = catalog) {
  const result = envelope('catalog', outcome('ok', 'CATALOG_LISTED', 'Available demo procedures.'))
  result.data.entries = entries.map(
    ({id, name, kind, domain, title, purpose, inputs, checks, effects, examples}) => ({
      id,
      name,
      kind,
      domain,
      title,
      purpose,
      checks,
      effects,
      examples,
      inputs: inputs.map(({name, description, required, choices, format}) => ({
        name,
        description,
        required,
        choices,
        format,
      })),
    }),
  )
  return result
}
