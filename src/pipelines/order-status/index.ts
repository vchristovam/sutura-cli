import {mask} from '../../core/model.js'
import {definePipeline, outcome, type Parameter} from '../../core/pipeline.js'

const status: Parameter = {
  name: 'status',
  type: 'enum',
  description: 'Requested order status',
  options: [
    {value: 'CONFIRMED', label: 'Confirmed', description: 'Request confirmation'},
    {value: 'CANCELLED', label: 'Cancelled', description: 'Request cancellation'},
    {value: 'REJECTED', label: 'Rejected', description: 'Report a rejection'},
    {value: 'SETTLED', label: 'Settled', description: 'Report completed settlement'},
  ],
}

const evidence: Parameter = {
  name: 'evidence',
  type: 'multiselect',
  description: 'Supporting records available for review',
  required: false,
  options: [
    {value: 'desk', label: 'Desk instruction'},
    {value: 'venue', label: 'Venue report'},
    {value: 'custodian', label: 'Custodian message'},
  ],
}

export default definePipeline({
  name: 'order-status',
  domain: 'Orders',
  title: 'Order status request',
  description: 'Draft a ticket for a requested order status. No order is changed.',
  arguments: [
    {name: 'orderRef', description: 'Synthetic order reference'},
    status,
    {name: 'urgent', type: 'boolean', description: 'Flag this request for urgent review'},
    evidence,
  ],
  examples: [
    'sutura order-status ORD-42 CANCELLED true desk,venue',
    'sutura order-status ORD-42 CONFIRMED false --json',
  ],
  fixtures: {
    draft: {input: {orderRef: 'ORD-42', status: 'CONFIRMED', urgent: 'false'}},
    'missing-status': {input: {orderRef: 'ORD-42', urgent: 'false'}},
    'settlement-report': {
      input: {orderRef: 'ORD-42', status: 'SETTLED', urgent: 'true', evidence: 'venue,custodian'},
    },
  },
  run({input}) {
    const priority = input.urgent === 'true' ? 'Urgent' : 'Routine'
    const records = input.evidence ? mask(evidence, input.evidence) : 'None selected'
    return outcome(
      'ok',
      'STATUS_REQUEST_DRAFTED',
      `${priority} review for order ${mask('orderRef', input.orderRef)}. Requested status: ${mask(status, input.status)}. Evidence: ${records}. No change made.`,
      'Verify the source records with the order desk before requesting a change.',
    )
  },
})
