import type {Check, Entry, Facts} from '../core/pipeline.js'
import {createCounterparty, missingAccount} from './decisions.js'
import type {Demo} from '../demo.js'
import {mask, outcome, type Decision, type Input, type Step} from '../core/model.js'

const meanings: Record<string, string> = {
  found: 'A unique record exists. Do not create a duplicate.',
  absent: 'No matching record. Check prerequisites before registration.',
  timeout: 'Lookup timed out. Absence cannot be established.',
  stale: 'The observation is stale. Refresh before proceeding.',
  ambiguous: 'Several matches exist. A unique target is required.',
  conflict: 'Ownership differs. Moving accounts is not authorized.',
  inactive: 'Inactive account. No reason supplied by the destination.',
  verified: 'The required details match.',
  unverified: 'No matching authoritative record.',
  blocked: 'Local registration is not permitted.',
  waiting: 'A booking desk is needed to evaluate availability.',
  ineligible: 'Booking is unavailable for this desk.',
  eligible: 'The booking context permits this account.',
  pending: 'Wait for the upstream integration to complete.',
  no_pending_delivery: 'No outstanding delivery would duplicate the change.',
  denied: 'Access is required before reading destination data.',
  expired: 'Sign in again and refresh the evidence.',
}

export function observe(entry: Entry, input: Input, demo: Demo, steps: Step[], reuse: Step[] = []): Decision {
  const facts: Facts = {writable: demo.canWrite}
  const access = demo.identity()
  if (access !== 'granted') {
    steps.push({
      id: 'identity',
      outcome: access,
      source: 'Demo identity',
      observedAt: demo.clock().toISOString(),
      evidence: 'Read permission unavailable',
      reason: meanings[access],
    })
    return access === 'expired'
      ? outcome(
          'denied',
          'ACCESS_EXPIRED',
          'Demo access expired.',
          'Sign in again and review fresh evidence.',
        )
      : outcome(
          'denied',
          'PERMISSION_DENIED',
          'Destination read permission is missing.',
          'Request lookup access.',
        )
  }
  const requiredInputs = entry.inputs.filter(f => f.required && !input[f.name]).map(f => f.name)
  if (requiredInputs.length)
    return {
      ...outcome(
        'needs_input',
        'INPUT_REQUIRED',
        'Required target information is missing.',
        'Supply ' + requiredInputs.join(', ') + '.',
      ),
      requiredInputs,
    }

  const account = 'Account ' + mask('accountRef', input.accountRef)
  const party = 'CNPJ ' + mask('cnpj', input.cnpj)
  const source = 'Demo HTTP'
  const sql = 'Demo SQL'
  const checks: Record<Check, [keyof Omit<Facts, 'writable'>, string, string, () => string]> = {
    'account-lookup': ['account', sql, account, () => demo.account(input.accountRef)],
    'counterparty-lookup': ['party', sql, party, () => demo.counterparty(input.cnpj)],
    'ownership-check': ['link', sql, 'Link and activity', () => demo.link(input)],
    'eligibility-check': [
      'eligibility',
      source,
      input.bookingContext || 'Default desk',
      () => demo.eligibility(input.bookingContext),
    ],
    'source-check': ['source', source, 'Source details and local policy', () => demo.source(input)],
    'delivery-check': ['delivery', source, 'Upstream delivery', () => demo.delivery()],
  }
  for (const id of entry.checks) {
    const [key, service, label, read] = checks[id]
    if (
      (key === 'link' && facts.account !== 'found') ||
      (key === 'eligibility' && (facts.link === 'conflict' || facts.link === 'inactive')) ||
      ((key === 'source' || key === 'delivery') &&
        (facts.account === 'found' ||
          (!facts.account && facts.party === 'found') ||
          (key === 'delivery' && facts.source !== 'verified')))
    ) {
      steps.push({
        id,
        outcome: 'skipped',
        source: service,
        observedAt: demo.clock().toISOString(),
        evidence: label,
        reason: 'Not required for this destination state.',
      })
      continue
    }
    const cached = reuse.find(s => s.id === id && key !== 'eligibility')
    const value = cached?.outcome ?? read()
    facts[key] = value
    steps.push(
      cached ?? {
        id,
        outcome: value,
        source: service,
        observedAt: demo.clock().toISOString(),
        evidence: label + ' · ' + value,
        reason: meanings[value],
      },
    )
    if (value === 'timeout')
      return outcome(
        'failed',
        'LOOKUP_TIMEOUT',
        service + ' lookup timed out.',
        'Retry the lookup before taking action.',
      )
    if (value === 'stale')
      return outcome(
        'needs_review',
        'STALE_DATA',
        'Destination data is stale.',
        'Obtain a fresh observation.',
      )
    if (value === 'ambiguous')
      return outcome(
        'needs_review',
        'AMBIGUOUS_MATCH',
        'Several destination records match.',
        'Investigate the duplicate records.',
      )
  }
  const decision = entry.decide(Object.freeze(facts), Object.freeze({...input}))
  if (decision.status !== 'proposed' && !decision.operations?.length) return decision
  const plan = decision.operations ?? []
  const eligible =
    plan.length === 1 && plan[0] === 'counterparty create' ? createCounterparty(facts) : missingAccount(facts)
  if (
    decision.status !== 'proposed' ||
    !plan.length ||
    plan.some(op => !entry.effects.includes(op)) ||
    eligible.status !== 'proposed' ||
    JSON.stringify(plan) !== JSON.stringify(eligible.operations)
  ) {
    return outcome(
      'failed',
      'INVALID_PROPOSAL',
      'The requested changes failed eligibility checks.',
      'Review the procedure.',
    )
  }
  return decision
}
