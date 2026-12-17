import {defaultActor, type Input, type Operation, type Effect} from './core/model.js'
import type {Entry} from './core/pipeline.js'

const seed: Input = {
  accountRef: 'AC-42',
  cnpj: '00DEMO00A00100',
  ticketRef: 'DEMO-17',
  bookingContext: 'DESK-A',
}
const available = {account: true, party: true}
const missing = {account: false, party: true}
const empty = {account: false, party: false}

interface Snapshot {
  account: boolean
  party: boolean
  otherOwner?: boolean
  inactive?: boolean
  ineligible?: boolean
  needsDesk?: boolean
  pending?: boolean
  ambiguous?: boolean
  timeout?: boolean
  denied?: boolean
  arrives?: boolean
  uncertain?: Operation
}

const snapshots: Record<string, Snapshot> = {
  ready: available,
  'wrong-owner': {...available, otherOwner: true},
  inactive: {...available, inactive: true},
  'not-selectable': {...available, ineligible: true},
  'pending-delivery': {...missing, pending: true},
  'account-missing': missing,
  'both-missing': empty,
  'missing-context': {...available, needsDesk: true},
  ambiguous: {...available, ambiguous: true},
  'read-error': {...missing, timeout: true},
  'access-denied': {...empty, denied: true},
  'arrived-during-review': {...missing, arrives: true},
  'second-write-timeout': {...empty, uncertain: 'account register'},
  'first-write-timeout': {...missing, uncertain: 'account register'},
}
export const fixtures = Object.keys(snapshots)
function snapshot(id: string) {
  if (!Object.hasOwn(snapshots, id)) throw Error('Invalid fixture')
  return snapshots[id]
}

export function scenarioFor(entry: Entry, fixture: string) {
  if (!Object.hasOwn(entry.fixtures, fixture)) throw Error('Invalid fixture')
  return entry.fixtures[fixture].scenario ?? 'ready'
}

export function defaultInput(entry: Entry, fixture: string): Input {
  const state = snapshot(scenarioFor(entry, fixture))
  const defaults = entry.fixtures[fixture].input
  return Object.fromEntries(
    entry.inputs.map(({name}) => [
      name,
      defaults?.[name] ?? (name === 'bookingContext' && state.needsDesk ? '' : (seed[name] ?? '')),
    ]),
  )
}

export class Demo {
  readonly calls: string[] = []
  readonly state: Snapshot
  readonly attempts: Effect[] = []
  expired = false
  canWrite = true
  stale = false
  localAllowed = true
  reject?: Operation
  constructor(
    fixture: string,
    public actor = defaultActor,
    readonly clock = () => new Date(),
  ) {
    this.state = {...snapshot(fixture)}
  }

  identity() {
    this.calls.push('identity')
    if (this.expired) return 'expired'
    if (this.state.denied) return 'denied'
    return 'granted'
  }

  account(accountRef?: string) {
    this.calls.push('account-lookup')
    if (this.state.timeout) return 'timeout'
    if (this.stale) return 'stale'
    if (accountRef !== seed.accountRef || !this.state.account) return 'absent'
    if (this.state.ambiguous) return 'ambiguous'
    return 'found'
  }

  counterparty(cnpj?: string) {
    this.calls.push('counterparty-lookup')
    if (this.state.timeout) return 'timeout'
    if (this.stale) return 'stale'
    if (cnpj !== seed.cnpj || !this.state.party) return 'absent'
    return 'found'
  }

  link(input: Input) {
    this.calls.push('ownership-check')
    if (this.state.otherOwner || input.cnpj !== seed.cnpj || !this.state.party) return 'conflict'
    return this.state.inactive ? 'inactive' : 'verified'
  }

  source(input: Input) {
    this.calls.push('source-check')
    if (input.cnpj !== seed.cnpj || (input.accountRef && input.accountRef !== seed.accountRef))
      return 'unverified'
    return this.localAllowed ? 'verified' : 'blocked'
  }

  delivery() {
    this.calls.push('delivery-check')
    return this.state.pending ? 'pending' : 'no_pending_delivery'
  }

  eligibility(desk?: string) {
    this.calls.push('eligibility-check')
    if (!desk && this.state.needsDesk) return 'waiting'
    return this.state.ineligible || (this.state.needsDesk && desk !== 'DESK-A') ? 'ineligible' : 'eligible'
  }

  beforeReviewCheck() {
    if (this.state.arrives) this.state.account = true
  }

  write(operation: Operation, input: Input, actor: string): Effect {
    this.calls.push(operation)
    const effect: Effect = {
      operation,
      reference: 'DEMO-OP-' + String(this.attempts.length + 1).padStart(2, '0'),
      outcome: 'unknown',
    }
    const unresolved = this.attempts.some(e => e.outcome === 'unknown')
    this.attempts.push(effect)
    try {
      if (unresolved || !this.permitted(operation, input, actor)) effect.outcome = 'rejected'
      else if (operation !== this.state.uncertain) {
        this.register(operation)
        effect.outcome = 'confirmed'
      }
    } catch {
      effect.outcome = 'unknown'
    }
    return effect
  }

  protected register(operation: Operation) {
    if (operation === 'counterparty create') this.state.party = true
    else this.state.account = true
  }

  private permitted(operation: Operation, input: Input, actor: string) {
    const s = this.state
    if (
      this.expired ||
      s.denied ||
      !this.canWrite ||
      this.actor !== actor ||
      this.reject === operation ||
      s.pending ||
      s.timeout ||
      this.stale ||
      !this.localAllowed ||
      s.ambiguous ||
      input.cnpj !== seed.cnpj ||
      s.account
    )
      return false
    if (operation === 'counterparty create') return !s.party
    return (
      operation === 'account register' &&
      s.party &&
      input.accountRef === seed.accountRef &&
      !s.ineligible &&
      (!s.needsDesk || input.bookingContext === 'DESK-A')
    )
  }

  reconcile(effect: Effect) {
    this.calls.push('reconcile ' + effect.reference)
    return this.attempts.find(e => e.reference === effect.reference)?.outcome ?? 'unknown'
  }
}
