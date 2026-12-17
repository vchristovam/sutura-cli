import {randomUUID} from 'node:crypto'
import type {Entry} from './pipeline.js'
import {defaultInput, Demo, scenarioFor} from '../demo.js'
import {
  defaultActor,
  outcome,
  mask,
  validate,
  version,
  type Action,
  type Decision,
  type Effect,
  type Input,
  type Result,
  type Step,
} from './model.js'
import {observe} from '../operations/observe.js'

export function envelope(entry: string | null, decision: Decision, runId: string = randomUUID()): Result {
  const {status, reason, summary, nextAction} = decision
  return {
    schemaVersion: 1,
    entry,
    runId,
    environment: 'demo',
    status,
    reason,
    summary,
    nextAction,
    data: {requiredInputs: decision.requiredInputs ?? [], steps: [], proposedActions: [], effects: []},
  }
}
export function invalid(entry: string | null) {
  return envelope(
    entry,
    outcome('invalid_input', 'INVALID_INPUT', 'Invalid command, flags or input.', 'Check command help.'),
  )
}
export function failure(entry: string | null) {
  return envelope(
    entry,
    outcome(
      'failed',
      'TECHNICAL_FAILURE',
      'The check could not be completed.',
      'Retry the read or escalate.',
    ),
  )
}
function actions(decision: Decision, input: Input): Action[] {
  return (decision.operations ?? []).map((operation, index) => ({
    id: 'a' + (index + 1),
    operation,
    dependsOn: index ? ['a' + index] : [],
    description:
      operation === 'counterparty create'
        ? 'Create and verify counterparty CP-17.'
        : 'Register account ' + mask('accountRef', input.accountRef) + ' under CP-17.',
  }))
}

export class SupportCase {
  readonly runId = randomUUID()
  readonly audit: {
    actor: string
    ticket?: string
    version: string
    procedureVersion: string
    result: Result
  }[] = []
  private pendingReview?: {review: Result; fingerprint: string}
  private previous?: Result
  private effects: Effect[] = []
  private target: Input

  constructor(
    readonly entry: Entry,
    readonly demo: Demo,
    input: Input,
  ) {
    this.target = validate(entry, input)
  }
  get actor() {
    return this.demo.actor
  }
  get input() {
    return {...this.target}
  }

  reauthenticate(actor = this.actor) {
    if (![defaultActor, 'demo-backup'].includes(actor)) throw Error('Invalid demo identity')
    this.demo.actor = actor
    this.demo.expired = false
    this.pendingReview = undefined
  }

  private record(decision: Decision, steps: Step[] = []) {
    const result = envelope(this.entry.id, decision, this.runId)
    const {ticketRef, cnpj, bookingContext} = this.target
    const ticket = ticketRef ? mask('ticketRef', ticketRef) : undefined
    if (ticket) result.summary = ticket + ' · ' + result.summary
    const proposed = actions(decision, this.target)
    result.data.steps = steps
    result.data.effects = structuredClone(this.effects)
    result.data.proposedActions = proposed
    if (proposed.length) {
      const account = proposed.some(a => a.operation === 'account register')
      result.data.review = [
        'DEMO · ' + this.actor + ' · CNPJ ' + mask('cnpj', cnpj),
        (proposed.length === 2
          ? 'Both records absent.'
          : account
            ? 'Account absent. Counterparty verified.'
            : 'Counterparty absent.') + ' Source verified. No delivery pending.',
        ...proposed.map(
          a =>
            a.id +
            (a.dependsOn.length ? ' after verified ' + a.dependsOn.join(', ') : '') +
            ' · ' +
            a.description,
        ),
        account
          ? 'Verify link, activity and booking in ' + (bookingContext || 'the default context') + '.'
          : 'Verify the destination counterparty.',
        'Stop on failure or uncertainty. Cancel to leave the destination unchanged.',
      ]
    }
    this.previous = structuredClone(result)
    this.audit.push({
      actor: this.actor,
      ticket,
      version,
      procedureVersion: version,
      result: structuredClone(result),
    })
    this.pendingReview = proposed.length ? {review: result, fingerprint: this.fingerprint(result)} : undefined
    return result
  }

  private fingerprint(result: Result) {
    const {steps, proposedActions, review} = result.data
    return JSON.stringify([
      this.runId,
      this.target,
      this.actor,
      result.environment,
      result.entry,
      result.status,
      result.reason,
      proposedActions,
      review,
      steps.map(s => [s.id, s.outcome]),
    ])
  }

  diagnose(overrides: Input = {}): Result {
    const changes = validate(this.entry, overrides)
    this.pendingReview = undefined
    const steps: Step[] = []
    try {
      const unresolved = this.effects.find(e => e.outcome === 'unknown')
      if (unresolved) {
        unresolved.outcome = this.demo.reconcile(unresolved)
        if (unresolved.outcome === 'unknown') return this.interrupted(steps)
      }
      this.target = {...this.target, ...changes}
      const reuse =
        this.previous?.reason === 'CONTEXT_REQUIRED' && Object.keys(changes).join() === 'bookingContext'
          ? this.previous.data.steps
          : []
      return this.record(observe(this.entry, this.target, this.demo, steps, reuse), steps)
    } catch {
      return this.effects.length
        ? this.interrupted(steps)
        : this.record(
            outcome('failed', 'TECHNICAL_FAILURE', 'A demo check failed.', 'Retry diagnosis.'),
            steps,
          )
    }
  }

  cancel() {
    if (this.effects.some(e => e.outcome !== 'rejected'))
      return this.interrupted(this.previous?.data.steps ?? [])
    return this.record(
      outcome('cancelled', 'CANCELLED', 'Cancelled before any change.'),
      this.previous?.data.steps,
    )
  }

  private interrupted(steps: Step[]): Result {
    const uncertain = this.effects.find(e => e.outcome === 'unknown')
    const confirmed = this.effects.filter(e => e.outcome === 'confirmed')
    const status = confirmed.length ? 'partial' : uncertain ? 'unknown' : 'failed'
    const summary = [
      ...confirmed.map(e => e.operation + ' confirmed (' + e.reference + ').'),
      ...(uncertain
        ? [uncertain.operation + ' outcome unknown. Check ' + uncertain.reference + ' before retrying.']
        : []),
      ...this.effects
        .filter(e => e.outcome === 'rejected')
        .map(e => e.operation + ' rejected (' + e.reference + ').'),
      'The full result remains unverified.',
    ].join(' ')
    return this.record(
      outcome(
        status,
        uncertain ? 'WRITE_UNCERTAIN' : status === 'partial' ? 'INCOMPLETE' : 'WRITE_REJECTED',
        summary,
        uncertain
          ? 'Reconcile ' + uncertain.reference + ' before retrying.'
          : 'Check destination state and remaining work.',
      ),
      steps,
    )
  }

  confirm(review: Result): Result {
    const pending = this.pendingReview
    this.pendingReview = undefined
    if (pending?.review !== review || pending.fingerprint !== this.fingerprint(review)) return this.diagnose()
    const steps: Step[] = []
    try {
      this.demo.beforeReviewCheck()
      const refreshed = this.diagnose()
      if (refreshed.status !== 'proposed' || this.fingerprint(refreshed) !== pending.fingerprint) {
        return refreshed
      }
      this.pendingReview = undefined
      steps.push(...refreshed.data.steps)
      const actor = this.actor
      const plan = refreshed.data.proposedActions
      for (const [index, action] of plan.entries()) {
        const effect = this.demo.write(action.operation, this.target, actor)
        this.effects.push(effect)
        steps.push({
          id: action.operation,
          source: 'Demo routine',
          observedAt: this.demo.clock().toISOString(),
          outcome: effect.outcome,
          evidence: effect.reference,
          reason: 'Verify the destination before continuing.',
        })
        if (effect.outcome !== 'confirmed') {
          if (effect.outcome === 'unknown') this.demo.reconcile(effect)
          return this.interrupted(steps)
        }
        const verification: Step[] = []
        const checked = observe(this.entry, this.target, this.demo, verification)
        steps.push(...verification.map(step => ({...step, id: 'verify-' + action.id + '-' + step.id})))
        const destination =
          action.operation === 'counterparty create' ? 'counterparty-lookup' : 'account-lookup'
        if (verification.find(s => s.id === destination)?.outcome !== 'found') {
          effect.outcome = 'unknown'
          this.demo.reconcile(effect)
          return this.interrupted(steps)
        }
        if (actor !== this.actor) return this.interrupted(steps)
        const remaining = plan.slice(index + 1)
        if (!remaining.length) {
          if (checked.status !== 'no_change') return this.interrupted(steps)
        } else if (
          checked.status !== 'proposed' ||
          JSON.stringify(checked.operations) !== JSON.stringify(remaining.map(a => a.operation))
        ) {
          return this.interrupted(steps)
        }
      }
      const completed = plan.map(a =>
        a.operation === 'counterparty create'
          ? 'Counterparty creation verified.'
          : 'Account registration, ownership and booking availability verified.',
      )
      return this.record(outcome('applied', 'CHANGES_VERIFIED', completed.join(' ')), steps)
    } catch {
      return this.interrupted(steps)
    }
  }
}

export function createCase(entry: Entry, fixture: string, overrides: unknown = {}, actor = defaultActor) {
  const session = new SupportCase(entry, new Demo(scenarioFor(entry, fixture)), {
    ...defaultInput(entry, fixture),
    ...validate(entry, overrides),
  })
  session.reauthenticate(actor)
  return session
}
