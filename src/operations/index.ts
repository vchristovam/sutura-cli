import {checks, type Entry} from '../core/pipeline.js'
import {fixtures} from '../demo.js'
import {createCounterparty, lookup, registerAccount} from './decisions.js'

export const accountRef = {
  name: 'accountRef',
  description: 'External settlement account reference',
  required: true,
}
export const cnpj = {
  name: 'cnpj',
  description: 'Brazilian legal entity identifier of the intended counterparty',
  required: true,
}
export const bookingContext = {
  name: 'bookingContext',
  description: 'Booking desk used for eligibility',
  required: false,
  choices: ['DESK-A', 'DESK-B'],
}
export const ticketRef = {
  name: 'ticketRef',
  description: 'Synthetic support ticket reference',
  required: false,
}
export const settlementInputs = [accountRef, cnpj, bookingContext, ticketRef]
export const scenarios = Object.fromEntries(fixtures.map(name => [name, {scenario: name}]))

const operation = {kind: 'operation', fixtures: scenarios, defaultFixture: 'ready'} as const
export const standalone: Entry[] = [
  {
    ...operation,
    name: 'account lookup',
    id: 'account lookup',
    domain: 'Account',
    title: 'Look up account',
    purpose: 'Find a destination account independently of the reported counterparty.',
    inputs: [accountRef, ticketRef],
    checks: ['account-lookup'],
    effects: [],
    examples: ['support account lookup --fixture wrong-owner --json'],
    decide: f => lookup(f.account, true),
  },
  {
    ...operation,
    name: 'account register',
    id: 'account register',
    domain: 'Account',
    title: 'Register account',
    purpose: 'Register a missing account for an existing verified counterparty.',
    inputs: settlementInputs,
    checks: [...checks],
    effects: ['account register'],
    defaultFixture: 'account-missing',
    examples: ['support account register --fixture account-missing --apply'],
    decide: registerAccount,
  },
  {
    ...operation,
    name: 'counterparty lookup',
    id: 'counterparty lookup',
    domain: 'Counterparty',
    title: 'Look up counterparty',
    purpose: 'Resolve a destination counterparty by CNPJ.',
    inputs: [cnpj, ticketRef],
    checks: ['counterparty-lookup'],
    effects: [],
    examples: ['support counterparty lookup --fixture ready --json'],
    decide: f => lookup(f.party, false),
  },
  {
    ...operation,
    name: 'counterparty create',
    id: 'counterparty create',
    domain: 'Counterparty',
    title: 'Create counterparty',
    purpose: 'Create one absent counterparty using verified source details.',
    inputs: [cnpj, ticketRef],
    checks: ['counterparty-lookup', 'source-check', 'delivery-check'],
    effects: ['counterparty create'],
    defaultFixture: 'both-missing',
    examples: ['support counterparty create --fixture both-missing --apply'],
    decide: createCounterparty,
  },
]
