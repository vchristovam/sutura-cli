import {definePipeline, outcome} from '../../core/pipeline.js'
import {ticketRef} from '../../operations/index.js'

export default definePipeline({
  name: 'allocation-mismatch',
  domain: 'Allocations',
  title: 'Allocation mismatch',
  description: 'Compare executed units with the total allocated across accounts for the same trade.',
  arguments: [
    {
      name: 'executedQty',
      format: 'whole-units',
      description: 'Executed quantity in positive whole units',
      example: '1000',
      validate: value => BigInt(value) > 0n,
    },
    {
      name: 'allocatedQty',
      format: 'whole-units',
      description: 'Sum of active allocations in the same whole units, including zero',
      example: '950',
    },
    ticketRef,
  ],
  fixtures: {
    'under-allocated': {input: {executedQty: '1000', allocatedQty: '950'}},
    matched: {input: {executedQty: '1000', allocatedQty: '1000'}},
    'over-allocated': {input: {executedQty: '1000', allocatedQty: '1100'}},
    'missing-total': {input: {executedQty: '1000', allocatedQty: ''}},
  },
  examples: ['sutura allocation-mismatch 1000 950', 'sutura allocation-mismatch 1000 1000 DEMO-23 --json'],
  run({input}) {
    const executed = BigInt(input.executedQty!)
    const allocated = BigInt(input.allocatedQty!)
    const difference = executed - allocated
    const totals = `${executed} executed, ${allocated} allocated.`
    if (difference === 0n) return outcome('no_change', 'ALLOCATION_MATCH', totals + ' Quantities match.')
    if (difference > 0n) {
      return outcome(
        'needs_review',
        'UNDER_ALLOCATED',
        `${totals} Unallocated quantity: ${difference}.`,
        'Check for missing or pending instructions before escalating to the allocations desk.',
      )
    }
    return outcome(
      'needs_review',
      'OVER_ALLOCATED',
      `${totals} Excess quantity: ${-difference}.`,
      'Check for duplicate instructions and superseded allocations with the allocations desk.',
    )
  },
})
