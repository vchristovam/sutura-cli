import type {Decision, EntryInfo, Field, Operation, Status} from './model.js'

export interface Facts {
  account?: string
  party?: string
  link?: string
  source?: string
  delivery?: string
  eligibility?: string
  writable: boolean
}
export interface Entry extends EntryInfo {
  decide: (facts: Facts) => Decision
}

export function outcome(status: Status, reason: string, summary: string, nextAction: string | null = null): Decision {
  return {status, reason, summary, nextAction}
}

const review = (code: string, message: string) =>
  outcome('needs_review', code, message, 'Escalate to the system owner before making changes.')

function lookup(value: string | undefined, account: boolean): Decision {
  const found = value === 'found'
  const label = account ? 'Account' : 'Counterparty'
  return outcome('ok', label.toUpperCase() + (found ? '_FOUND' : '_ABSENT'),
    label + (found ? ' found at the destination.' : ' absent at the destination.'))
}

export function registration(f: Facts, operations: Operation[]): Decision {
  if (f.source !== 'verified') return review('SOURCE_UNVERIFIED', 'Source details or local registration rights could not be verified.')
  if (f.delivery === 'pending') return outcome('pending', 'DELIVERY_PENDING', 'Delivery is still pending.', 'Recheck delivery later or finish with this update.')
  if (f.delivery !== 'no_pending_delivery') return review('DELIVERY_UNVERIFIED', 'Delivery could not be verified.')
  if (!f.writable) return outcome('denied', 'PERMISSION_DENIED', 'Registration permission is missing.', 'Request registration access.')
  const both = operations.length === 2
  const reason = both ? 'BOTH_RECORDS_ABSENT' : operations[0] === 'account register' ? 'ACCOUNT_ABSENT' : 'COUNTERPARTY_ABSENT'
  return {...outcome('proposed', reason, (both ? 'Two registrations' : 'One registration') + ' proposed. No changes made.',
    'Review the proposal in an interactive session.'), operations}
}

export function createCounterparty(f: Facts): Decision {
  if (f.party === 'found') return outcome('no_change', 'COUNTERPARTY_PRESENT', 'Counterparty already registered.')
  if (f.party !== 'absent') return review('UNVERIFIED_TARGET', 'Counterparty absence is unverified.')
  return registration(f, ['counterparty create'])
}

function accountDecision(f: Facts, allowCreate: boolean): Decision {
  if (f.account === 'found') {
    if (f.link === 'conflict' || f.party !== 'found') return review('OWNER_CONFLICT', 'Account ownership conflicts with the reported counterparty.')
    if (f.link === 'inactive') return review('ACCOUNT_INACTIVE', 'The account is inactive. No reactivation is authorized.')
    if (f.link !== 'verified') return review('UNVERIFIED_TARGET', 'Ownership is unverified.')
  } else if (f.account !== 'absent' || !['found', 'absent'].includes(f.party ?? '')) {
    return review('UNVERIFIED_TARGET', 'Destination state is unverified.')
  }
  if (f.eligibility === 'waiting') return {
    ...outcome('needs_input', 'CONTEXT_REQUIRED', 'A desk is required to check booking eligibility.', 'Supply DESK-A or DESK-B.'),
    requiredInputs: ['bookingContext'],
  }
  if (f.eligibility !== 'eligible') return review('ACCOUNT_INELIGIBLE', 'The account is unavailable in this booking context.')
  if (f.account === 'found') return outcome('no_change', 'ACCOUNT_AVAILABLE', 'Account is linked, active and available for booking.')
  if (f.party === 'absent' && !allowCreate) return review('COUNTERPARTY_REQUIRED', 'Register and verify the counterparty first.')
  return registration(f, f.party === 'absent' ? ['counterparty create', 'account register'] : ['account register'])
}

export const registerAccount = (facts: Facts) => accountDecision(facts, false)
export const missingAccount = (facts: Facts) => accountDecision(facts, true)

function fields(...required: Field[]): EntryInfo['inputs'] {
  const inputs = required.map(name => ({name, required: true}))
  if (required.length === 2) inputs.push({name: 'bookingContext', required: false})
  return [...inputs, {name: 'ticketRef', required: false}]
}
const accountChecks = ['account-lookup', 'counterparty-lookup', 'ownership-check', 'eligibility-check', 'source-check', 'delivery-check']
const bothInputs = fields('accountRef', 'cnpj')

export const catalog: Entry[] = [
  {
    id: 'settlement missing-account', kind: 'workflow', domain: 'Settlement', title: 'Missing settlement account',
    purpose: 'Find why a settlement account is missing from booking and verify any approved correction.',
    inputs: bothInputs, checks: accountChecks, effects: ['counterparty create', 'account register'],
    examples: ['support settlement missing-account --fixture both-missing --json', 'support settlement missing-account --fixture both-missing --apply'],
    decide: missingAccount,
  },
  {
    id: 'account lookup', kind: 'operation', domain: 'Account', title: 'Look up account',
    purpose: 'Find a destination account independently of the reported counterparty.',
    inputs: fields('accountRef'), checks: ['account-lookup'], effects: [],
    examples: ['support account lookup --fixture wrong-owner --json'], decide: f => lookup(f.account, true),
  },
  {
    id: 'account register', kind: 'operation', domain: 'Account', title: 'Register account',
    purpose: 'Register a missing account for an existing verified counterparty.',
    inputs: bothInputs, checks: accountChecks, effects: ['account register'],
    examples: ['support account register --fixture account-missing --apply'], decide: registerAccount,
  },
  {
    id: 'counterparty lookup', kind: 'operation', domain: 'Counterparty', title: 'Look up counterparty',
    purpose: 'Resolve a destination counterparty by CNPJ.',
    inputs: fields('cnpj'), checks: ['counterparty-lookup'], effects: [],
    examples: ['support counterparty lookup --fixture ready --json'], decide: f => lookup(f.party, false),
  },
  {
    id: 'counterparty create', kind: 'operation', domain: 'Counterparty', title: 'Create counterparty',
    purpose: 'Create one absent counterparty using verified source details.',
    inputs: fields('cnpj'), checks: ['counterparty-lookup', 'source-check', 'delivery-check'], effects: ['counterparty create'],
    examples: ['support counterparty create --fixture both-missing --apply'], decide: createCounterparty,
  },
]
