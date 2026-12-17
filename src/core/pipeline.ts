import type {Argument, Decision, EntryInfo, FieldOption, Input, Operation} from './model.js'
export {outcome} from './model.js'

export interface Facts {
  account?: string
  party?: string
  link?: string
  source?: string
  delivery?: string
  eligibility?: string
  writable: boolean
}

export const checks = [
  'account-lookup',
  'counterparty-lookup',
  'ownership-check',
  'eligibility-check',
  'source-check',
  'delivery-check',
] as const
export type Check = (typeof checks)[number]
export type Fixtures = Record<string, {scenario?: string; input?: Input}>

export interface Entry extends EntryInfo {
  checks: Check[]
  fixtures: Fixtures
  defaultFixture: string
  decide: (facts: Readonly<Facts>, input: Readonly<Input>) => Decision
}

export type Parameter = Omit<Argument, 'type' | 'options' | 'choices' | 'format'> &
  (
    | {type?: 'string'; format?: 'whole-units'; options?: never; choices?: never}
    | {type?: never; choices: string[]; options?: never; format?: never}
    | {type: 'enum' | 'multiselect'; options: FieldOption[]; choices?: never; format?: never}
    | {type: 'boolean'; choices?: never; options?: never; format?: never}
  )

interface Pipeline {
  name: string
  id?: string
  domain: string
  title: string
  description: string
  arguments: Parameter[]
  checks?: Check[]
  effects?: Operation[]
  examples?: string[]
  fixtures?: Fixtures
  defaultFixture?: string
  run: (context: {input: Readonly<Input>; facts: Readonly<Facts>}) => Decision
}

export function definePipeline(pipeline: Pipeline): Entry {
  const fixtures = pipeline.fixtures ?? {ready: {}}
  const defaultFixture = pipeline.defaultFixture ?? Object.keys(fixtures)[0]
  const id = pipeline.id ?? pipeline.name
  return {
    name: pipeline.name,
    id,
    kind: 'workflow',
    domain: pipeline.domain,
    title: pipeline.title,
    purpose: pipeline.description,
    inputs: pipeline.arguments.map(field => ({...field, required: field.required ?? true})),
    checks: pipeline.checks ?? [],
    effects: pipeline.effects ?? [],
    examples: pipeline.examples ?? ['sutura ' + pipeline.name + ' --fixture ' + defaultFixture + ' --json'],
    fixtures,
    defaultFixture,
    decide: (facts, input) => pipeline.run({facts, input}),
  }
}
