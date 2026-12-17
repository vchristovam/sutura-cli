import {definePipeline, outcome} from '../../core/pipeline.js'

export default definePipeline({
  name: 'check-region',
  title: 'Check region',
  domain: 'Routing',
  description: 'Determine whether a ticket belongs to the west support desk.',
  arguments: [
    {
      name: 'region',
      description: 'Region assigned to the ticket',
      type: 'enum',
      options: [
        {value: 'WEST', label: 'West', description: 'Western desk'},
        {value: 'EAST', label: 'East', description: 'Eastern desk'},
      ],
      example: 'WEST',
    },
  ],
  fixtures: {
    'local-only': {input: {region: 'WEST'}},
    'another-desk': {input: {region: 'EAST'}},
  },
  examples: ['sutura check-region WEST', 'sutura check-region EAST --json'],
  run: ({input}) =>
    input.region === 'WEST'
      ? outcome('ok', 'WEST_REGION', 'The west desk handles this ticket.')
      : outcome(
          'needs_review',
          'OTHER_REGION',
          'Another desk handles this ticket.',
          'Route to the east desk.',
        ),
})
