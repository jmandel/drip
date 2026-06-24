const SYS = {
  loinc: 'http://loinc.org',
  sct: 'http://snomed.info/sct',
  ucum: 'http://unitsofmeasure.org',
  obsCat: 'http://terminology.hl7.org/CodeSystem/observation-category',
  cycle: 'https://cycle.fhir.me/CodeSystem/cycle',
  drip: 'https://dripapp.org/fhir/CodeSystem/drip-symptoms',
}

const PROFILE = {
  bundle: 'https://cycle.fhir.me/StructureDefinition/period-tracking-bundle',
  panel: 'https://cycle.fhir.me/StructureDefinition/daily-tracking-panel',
  fact: 'https://cycle.fhir.me/StructureDefinition/period-tracking-fact',
}

const FLOW_CODES = ['flow-spotting', 'flow-light', 'flow-moderate', 'flow-heavy']

const PAIN_FINDINGS = {
  cramps: {
    code: '431416001',
    display: 'Cramp',
  },
  headache: {
    code: '25064002',
    display: 'Headache',
  },
  backache: {
    code: '161891005',
    display: 'Backache',
  },
  nausea: {
    code: '422587007',
    display: 'Nausea',
  },
  migraine: {
    code: '37796009',
    display: 'Migraine',
  },
}

const MOOD_FINDINGS = {
  sad: {
    code: '366979004',
    display: 'Low mood',
  },
  stressed: {
    code: '73595000',
    display: 'Stress',
  },
  fatigue: {
    code: '84229001',
    display: 'Fatigue',
  },
  angry: {
    code: '24199005',
    display: 'Irritability',
  },
  anxious: {
    code: '48694002',
    display: 'Anxiety',
  },
}

const TEXT = {
  balanced: 'Balanced mood',
  energetic: 'Energetic mood',
  fine: 'Fine mood',
  happy: 'Happy mood',
  other: 'Other mood',
  ovulationPain: 'Ovulation pain',
  tenderBreasts: 'Tender breasts',
}

export function buildPeriodTrackingBundle(cycleDays, options = {}) {
  const sourceDays = Array.from(cycleDays || [])
    .filter((day) => day && day.date)
    .sort((a, b) => a.date.localeCompare(b.date))

  const patientId = options.patientId || 'drip-user'
  const deviceId = options.deviceId || 'drip-app'
  const timestamp = options.timestamp || new Date().toISOString()
  const bundleId = options.bundleId || `drip-period-tracking-${dateCompact(timestamp)}`
  const entries = [
    entry('Patient', patientId, patientResource(patientId)),
    entry('Device', deviceId, deviceResource(deviceId, options.appVersion)),
  ]

  const provenanceTargets = [`Patient/${patientId}`, `Device/${deviceId}`]
  const panelEntries = []
  const factEntries = []

  sourceDays.forEach((day) => {
    const facts = buildFactsForDay(day, patientId, deviceId)
    const note = day.note && day.note.value ? day.note.value : null

    if (!facts.length && !note) return

    factEntries.push(...facts.map((resource) => entry('Observation', resource.id, resource)))

    const panel = dailyPanel(day.date, facts, note, patientId, deviceId)
    panelEntries.push(entry('Observation', panel.id, panel))
    provenanceTargets.push(`Observation/${panel.id}`)
    facts.forEach((fact) => provenanceTargets.push(`Observation/${fact.id}`))
  })

  if (!factEntries.length && !panelEntries.length) {
    throw new Error('No FHIR-exportable period tracking data was found')
  }

  entries.push(...factEntries, ...panelEntries)
  entries.push(
    entry(
      'Provenance',
      'drip-period-tracking-export',
      provenanceResource(provenanceTargets, timestamp, patientId, deviceId)
    )
  )

  return {
    resourceType: 'Bundle',
    id: bundleId,
    meta: {
      profile: [PROFILE.bundle],
    },
    identifier: {
      system: 'https://dripapp.org/fhir/period-tracking-export',
      value: bundleId,
    },
    type: 'collection',
    timestamp,
    entry: entries,
  }
}

function buildFactsForDay(day, patientId, deviceId) {
  const facts = []
  const compactDate = dateCompact(day.date)

  if (day.bleeding && typeof day.bleeding.value === 'number') {
    const flowCode = FLOW_CODES[day.bleeding.value]
    if (!flowCode) {
      throw new Error(`Unsupported bleeding value ${day.bleeding.value} on ${day.date}`)
    }

    const statusCode = day.bleeding.exclude ? '289895005' : '289894009'
    facts.push(
      factObservation({
        id: `status-${compactDate}`,
        date: day.date,
        patientId,
        deviceId,
        code: loincCode('8678-5', 'Menstrual status - Reported'),
        valueCodeableConcept: sctConcept(
          statusCode,
          day.bleeding.exclude ? 'Not currently menstruating' : 'Menstruating'
        ),
      })
    )
    facts.push(
      factObservation({
        id: `flow-${compactDate}`,
        date: day.date,
        patientId,
        deviceId,
        code: cycleCode('menstrual-flow', 'Patient-reported menstrual flow category'),
        valueCodeableConcept: cycleCodeableConcept(flowCode),
      })
    )
  }

  if (
    day.temperature &&
    Number.isFinite(day.temperature.value) &&
    !day.temperature.exclude
  ) {
    facts.push(
      factObservation({
        id: `bbt-${compactDate}`,
        date: effectiveDateTime(day.date, day.temperature.time),
        patientId,
        deviceId,
        categoryCode: 'vital-signs',
        categoryDisplay: 'Vital Signs',
        code: loincCode('8310-5', 'Body temperature'),
        valueQuantity: {
          value: day.temperature.value,
          unit: 'degree Celsius',
          system: SYS.ucum,
          code: 'Cel',
        },
        method: sctConcept('281660007', 'Basal measurement'),
        note: day.temperature.note,
      })
    )
  }

  addSelectedFindings({
    facts,
    source: day.pain,
    keys: ['cramps', 'headache', 'backache', 'nausea', 'tenderBreasts', 'migraine', 'ovulationPain', 'other'],
    compactDate,
    date: day.date,
    patientId,
    deviceId,
    code: loincCode('75325-1', 'Symptom'),
    standardFindings: PAIN_FINDINGS,
    idPrefix: 'pain',
  })

  addSelectedFindings({
    facts,
    source: day.mood,
    keys: ['happy', 'sad', 'stressed', 'balanced', 'fine', 'anxious', 'energetic', 'fatigue', 'angry', 'other'],
    compactDate,
    date: day.date,
    patientId,
    deviceId,
    code: loincCode('80296-7', 'Mood'),
    standardFindings: MOOD_FINDINGS,
    idPrefix: 'mood',
  })

  return facts
}

function addSelectedFindings({
  facts,
  source,
  keys,
  compactDate,
  date,
  patientId,
  deviceId,
  code,
  standardFindings,
  idPrefix,
}) {
  if (!source) return

  keys.forEach((key) => {
    if (source[key] !== true) return

    const finding = standardFindings[key]
    const display = finding ? finding.display : TEXT[key] || key
    const concept = finding
      ? sctConcept(finding.code, display)
      : appNativeConcept(key, display, source.note)

    facts.push(
      factObservation({
        id: `${idPrefix}-${key}-${compactDate}`,
        date,
        patientId,
        deviceId,
        code,
        valueCodeableConcept: concept,
        note: key === 'other' ? source.note : null,
      })
    )
  })
}

function dailyPanel(date, facts, note, patientId, deviceId) {
  const id = `panel-${dateCompact(date)}`
  const panel = {
    resourceType: 'Observation',
    id,
    meta: {
      profile: [PROFILE.panel],
    },
    status: 'final',
    category: [category('survey', 'Survey')],
    code: cycleCode('daily-tracking-panel', 'Daily tracking panel'),
    subject: reference('Patient', patientId),
    effectiveDateTime: date,
    performer: [reference('Patient', patientId)],
    device: reference('Device', deviceId),
  }

  if (facts.length) {
    panel.hasMember = facts.map((fact) => reference('Observation', fact.id))
  }

  if (note) {
    panel.note = [{ text: note }]
  }

  return panel
}

function factObservation({
  id,
  date,
  patientId,
  deviceId,
  categoryCode = 'survey',
  categoryDisplay = 'Survey',
  code,
  valueCodeableConcept,
  valueQuantity,
  method,
  note,
}) {
  const resource = {
    resourceType: 'Observation',
    id,
    meta: {
      profile: [PROFILE.fact],
    },
    status: 'final',
    category: [category(categoryCode, categoryDisplay)],
    code,
    subject: reference('Patient', patientId),
    effectiveDateTime: date,
    performer: [reference('Patient', patientId)],
    device: reference('Device', deviceId),
  }

  if (valueCodeableConcept) resource.valueCodeableConcept = valueCodeableConcept
  if (valueQuantity) resource.valueQuantity = valueQuantity
  if (method) resource.method = method
  if (note) resource.note = [{ text: note }]

  return resource
}

function patientResource(id) {
  return {
    resourceType: 'Patient',
    id,
    text: {
      status: 'generated',
      div: '<div xmlns="http://www.w3.org/1999/xhtml"><p>drip. local app user. No directly identifying patient details are included in this export.</p></div>',
    },
  }
}

function deviceResource(id, appVersion = 'local-demo') {
  return {
    resourceType: 'Device',
    id,
    status: 'active',
    deviceName: [
      {
        name: 'drip.',
        type: 'user-friendly-name',
      },
    ],
    type: {
      text: 'Period-tracking application',
    },
    version: [
      {
        value: appVersion,
      },
    ],
  }
}

function provenanceResource(targets, timestamp, patientId, deviceId) {
  return {
    resourceType: 'Provenance',
    id: 'drip-period-tracking-export',
    target: targets.map(referenceFromString),
    recorded: timestamp,
    agent: [
      {
        type: {
          text: 'Assembler',
        },
        who: reference('Device', deviceId),
      },
      {
        type: {
          text: 'Author',
        },
        who: reference('Patient', patientId),
      },
    ],
  }
}

function entry(type, id, resource) {
  return {
    fullUrl: `https://dripapp.org/fhir/${type}/${id}`,
    resource,
  }
}

function category(code, display) {
  return {
    coding: [
      {
        system: SYS.obsCat,
        code,
        display,
      },
    ],
  }
}

function reference(type, id) {
  return {
    reference: `${type}/${id}`,
  }
}

function referenceFromString(value) {
  return {
    reference: value,
  }
}

function loincCode(code, display) {
  return {
    coding: [
      {
        system: SYS.loinc,
        code,
        display,
      },
    ],
  }
}

function cycleCode(code, display) {
  return {
    coding: [
      {
        system: SYS.cycle,
        code,
        display,
      },
    ],
  }
}

function sctConcept(code, display) {
  return {
    coding: [
      {
        system: SYS.sct,
        code,
        display,
      },
    ],
  }
}

function cycleCodeableConcept(code) {
  return {
    coding: [
      {
        system: SYS.cycle,
        code,
      },
    ],
  }
}

function appNativeConcept(code, display, note) {
  return {
    coding: [
      {
        system: SYS.drip,
        code,
        display,
      },
    ],
    text: note && code === 'other' ? `${display}: ${note}` : display,
  }
}

function dateCompact(value) {
  return String(value).replace(/[^0-9]/g, '').slice(0, 14)
}

function effectiveDateTime(date, time) {
  if (!time) return date
  return `${date}T${String(time).slice(0, 5)}:00`
}
