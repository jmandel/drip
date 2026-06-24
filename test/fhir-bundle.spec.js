import { buildPeriodTrackingBundle } from '../lib/fhir-sharing/fhir-bundle'
import { buildSampleCycleDays } from '../lib/fhir-sharing/sample-data'

describe('period tracking FHIR Bundle export', () => {
  test('builds an IG-shaped Bundle from the rich Drip sample dataset', () => {
    const bundle = buildPeriodTrackingBundle(buildSampleCycleDays(), {
      timestamp: '2026-06-23T12:00:00.000Z',
      bundleId: 'test-export',
    })

    const resources = bundle.entry.map((entry) => entry.resource)
    const observations = resources.filter(
      (resource) => resource.resourceType === 'Observation'
    )
    const panels = observations.filter((observation) =>
      hasCode(
        observation.code,
        'https://cycle.fhir.me/CodeSystem/cycle',
        'daily-tracking-panel'
      )
    )
    const facts = observations.filter((observation) =>
      observation.meta.profile.includes(
        'https://cycle.fhir.me/StructureDefinition/period-tracking-fact'
      )
    )

    expect(bundle.resourceType).toBe('Bundle')
    expect(bundle.meta.profile).toContain(
      'https://cycle.fhir.me/StructureDefinition/period-tracking-bundle'
    )
    expect(bundle.type).toBe('collection')
    expect(resources.filter((resource) => resource.resourceType === 'Patient')).toHaveLength(1)
    expect(resources.filter((resource) => resource.resourceType === 'Device')).toHaveLength(1)
    expect(resources.filter((resource) => resource.resourceType === 'Provenance')).toHaveLength(1)
    expect(panels.length).toBeGreaterThan(40)
    expect(facts.length).toBeGreaterThan(100)
  })

  test('keeps derived cycle starts out of the exported clinical facts', () => {
    const bundle = buildPeriodTrackingBundle(
      [
        {
          date: '2026-01-01',
          isCycleStart: true,
          bleeding: { value: 2, exclude: false },
        },
      ],
      { timestamp: '2026-06-23T12:00:00.000Z' }
    )

    expect(JSON.stringify(bundle)).not.toContain('isCycleStart')
  })

  test('maps excluded bleeding as intermenstrual flow, not menstruation', () => {
    const bundle = buildPeriodTrackingBundle(
      [
        {
          date: '2026-01-01',
          isCycleStart: false,
          bleeding: { value: 0, exclude: true },
        },
      ],
      { timestamp: '2026-06-23T12:00:00.000Z' }
    )

    const status = bundle.entry
      .map((entry) => entry.resource)
      .find((resource) => resource.id === 'status-20260101')
    const flow = bundle.entry
      .map((entry) => entry.resource)
      .find((resource) => resource.id === 'flow-20260101')

    expect(status.valueCodeableConcept.coding[0].code).toBe('289895005')
    expect(flow.valueCodeableConcept.coding[0].code).toBe('flow-spotting')
  })

  test('omits excluded temperature from the normalized viewer path', () => {
    const bundle = buildPeriodTrackingBundle(
      [
        {
          date: '2026-01-01',
          isCycleStart: false,
          temperature: {
            value: 37.2,
            exclude: true,
            time: '06:45',
            note: null,
          },
          note: {
            value: 'Fever, do not use for fertility calculations.',
          },
        },
      ],
      { timestamp: '2026-06-23T12:00:00.000Z' }
    )

    const serialized = JSON.stringify(bundle)

    expect(serialized).not.toContain('8310-5')
    expect(serialized).toContain('Fever, do not use for fertility calculations.')
  })

  test('fails clearly on unsupported bleeding values', () => {
    expect(() =>
      buildPeriodTrackingBundle(
        [
          {
            date: '2026-01-01',
            isCycleStart: false,
            bleeding: { value: 9, exclude: false },
          },
        ],
        { timestamp: '2026-06-23T12:00:00.000Z' }
      )
    ).toThrow('Unsupported bleeding value 9 on 2026-01-01')
  })
})

function hasCode(codeableConcept, system, code) {
  return codeableConcept.coding.some(
    (coding) => coding.system === system && coding.code === code
  )
}
