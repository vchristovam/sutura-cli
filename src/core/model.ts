import pkg from '../../package.json' with {type: 'json'}

export const version = pkg.version
export const defaultActor = 'demo-operator'
export const exitCodes = {
  ok: 0,
  no_change: 0,
  proposed: 0,
  applied: 0,
  failed: 1,
  invalid_input: 2,
  needs_input: 3,
  needs_review: 3,
  pending: 3,
  denied: 4,
  partial: 5,
  unknown: 6,
  cancelled: 7,
}
export type Status = keyof typeof exitCodes
export type Field = string
export type Input = Partial<Record<Field, string>>
export const operations = ['counterparty create', 'account register'] as const
export type Operation = (typeof operations)[number]
export interface Action {
  id: string
  operation: Operation
  dependsOn: string[]
  description: string
}
export interface Effect {
  operation: Operation
  reference: string
  outcome: 'confirmed' | 'unknown' | 'rejected'
}
export interface Step {
  id: string
  outcome: string
  source: string
  observedAt: string
  evidence: string
  reason: string
}
export interface Decision {
  status: Status
  reason: string
  summary: string
  nextAction: string | null
  operations?: Operation[]
  requiredInputs?: Field[]
}
export interface Argument {
  name: string
  description: string
  format?: 'whole-units'
  required?: boolean
  choices?: string[]
  example?: string
  validate?: (value: string) => boolean
}

export interface EntryInfo {
  name: string
  id: string
  kind: 'workflow' | 'operation'
  domain: string
  title: string
  purpose: string
  inputs: (Argument & {required: boolean})[]
  checks: string[]
  effects: Operation[]
  examples: string[]
}
export interface Result {
  schemaVersion: 1
  entry: string | null
  environment: 'demo'
  runId: string
  status: Status
  reason: string
  summary: string
  nextAction: string | null
  data: {
    steps: Step[]
    requiredInputs: Field[]
    proposedActions: Action[]
    effects: Effect[]
    review?: string[]
    entries?: EntryInfo[]
  }
}

export function outcome(
  status: Status,
  reason: string,
  summary: string,
  nextAction: string | null = null,
): Decision {
  return {status, reason, summary, nextAction}
}

export function mask(field: Field | Argument, value?: string): string {
  if (!value) return '(unset)'
  if (typeof field !== 'string') {
    if (field.format === 'whole-units' && /^\d+$/.test(value)) return value
    return mask(field.name, value)
  }
  if (field === 'bookingContext' && ['DESK-A', 'DESK-B'].includes(value)) return value
  if (field === 'ticketRef' && /^DEMO-[0-9]{1,6}$/.test(value)) return value
  return value.length > 3 && /^[A-Za-z0-9-]+$/.test(value) ? '***' + value.slice(-2) : '***'
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseRequest(value: unknown): {fixture: string; input?: unknown} {
  if (
    !record(value) ||
    typeof value.fixture !== 'string' ||
    Object.keys(value).some(k => k !== 'fixture' && k !== 'input')
  )
    throw Error('Invalid request')
  return {fixture: value.fixture, input: value.input}
}

export function validate(entry: EntryInfo, input: unknown): Input {
  if (!record(input)) throw Error('Invalid input')
  const values: Input = {}
  for (const [key, value] of Object.entries(input)) {
    const field = entry.inputs.find(f => f.name === key)
    if (
      !field ||
      typeof value !== 'string' ||
      !/^[A-Za-z0-9-]{0,64}$/.test(value) ||
      (value && field.format === 'whole-units' && !/^\d+$/.test(value)) ||
      (value && field.choices && !field.choices.includes(value)) ||
      (value && field.validate && !field.validate(value)) ||
      (key === 'bookingContext' && value && !['DESK-A', 'DESK-B'].includes(value))
    ) {
      throw Error('Invalid field')
    }
    values[key] = value
  }
  return values
}
