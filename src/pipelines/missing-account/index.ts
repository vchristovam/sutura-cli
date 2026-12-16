import {checks, definePipeline} from '../../core/pipeline.js'
import {settlementInputs} from '../../operations/index.js'
import {missingAccount} from '../../operations/decisions.js'
import {fixtures} from './fixtures.js'

export default definePipeline({
  name: 'missing-account',
  id: 'settlement missing-account',
  domain: 'Settlement',
  title: 'Missing settlement account',
  description: 'Find why a settlement account is missing from booking and verify any approved correction.',
  arguments: settlementInputs,
  checks: [...checks],
  effects: ['counterparty create', 'account register'],
  examples: ['support settlement missing-account --fixture both-missing --json', 'support settlement missing-account --fixture both-missing --apply'],
  fixtures,
  defaultFixture: 'both-missing',
  run: ({facts}) => missingAccount(facts),
})
