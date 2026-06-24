import { LocalDate } from '@js-joda/core'

const CYCLE_STARTS = [
  '2025-12-08',
  '2026-01-05',
  '2026-02-02',
  '2026-03-03',
  '2026-03-31',
  '2026-04-28',
  '2026-05-26',
]

const BLEEDING_PATTERN = [2, 2, 1, 1, 0]

export function buildSampleCycleDays() {
  const days = new Map()

  CYCLE_STARTS.forEach((start, cycleIndex) => {
    BLEEDING_PATTERN.forEach((value, offset) => {
      const date = addDays(start, offset)
      const day = ensureDay(days, date)
      day.bleeding = { value, exclude: false }
      day.pain = {
        cramps: offset < 3 ? true : null,
        headache: offset === 0 || (cycleIndex % 2 === 0 && offset === 1) ? true : null,
        backache: offset === 1 ? true : null,
        nausea: null,
        tenderBreasts: null,
        migraine: null,
        ovulationPain: null,
        other: null,
        note: null,
      }
      day.mood = {
        happy: null,
        sad: offset < 2 ? true : null,
        stressed: cycleIndex % 3 === 0 && offset === 0 ? true : null,
        balanced: null,
        fine: null,
        anxious: null,
        energetic: null,
        fatigue: offset < 4 ? true : null,
        angry: offset === 0 ? true : null,
        other: null,
        note: null,
      }
    })

    addTemperatureSeries(days, start, cycleIndex)
    addPmsAndOvulation(days, start, cycleIndex)
  })

  ensureDay(days, '2026-03-18').bleeding = { value: 0, exclude: true }
  ensureDay(days, '2026-03-18').note = {
    value: 'One day of spotting marked as not menstrual bleeding.',
  }
  ensureDay(days, '2026-04-14').bleeding = { value: 0, exclude: true }

  ensureDay(days, '2026-02-03').note = {
    value: 'Needed ibuprofen for cramps before work.',
  }
  ensureDay(days, '2026-05-28').note = {
    value: 'Flow lighter than usual this cycle.',
  }

  return Array.from(days.values()).sort((a, b) => a.date.localeCompare(b.date))
}

function addTemperatureSeries(days, start, cycleIndex) {
  for (let offset = 1; offset <= 21; offset++) {
    if ((cycleIndex + offset) % 9 === 0) continue

    const shifted = offset >= 15
    const base = shifted ? 36.72 : 36.36
    const wave = ((cycleIndex * 3 + offset) % 5) * 0.03
    const date = addDays(start, offset)
    const day = ensureDay(days, date)

    day.temperature = {
      value: Number((base + wave).toFixed(2)),
      exclude: false,
      time: '06:45',
      note: null,
    }
  }
}

function addPmsAndOvulation(days, start, cycleIndex) {
  const pmsOffsets = [-4, -3, -2]
  const nextStart = CYCLE_STARTS[cycleIndex + 1]

  if (nextStart) {
    pmsOffsets.forEach((offset) => {
      const day = ensureDay(days, addDays(nextStart, offset))
      day.mood = {
        happy: null,
        sad: true,
        stressed: offset === -3 ? true : null,
        balanced: null,
        fine: null,
        anxious: offset === -2 ? true : null,
        energetic: null,
        fatigue: true,
        angry: offset === -4 ? true : null,
        other: null,
        note: null,
      }
      day.pain = {
        cramps: null,
        headache: offset === -3 ? true : null,
        backache: null,
        nausea: null,
        tenderBreasts: true,
        migraine: null,
        ovulationPain: null,
        other: null,
        note: null,
      }
    })
  }

  const ovu = ensureDay(days, addDays(start, 14))
  ovu.pain = {
    cramps: null,
    headache: null,
    backache: null,
    nausea: null,
    tenderBreasts: null,
    migraine: null,
    ovulationPain: true,
    other: null,
    note: null,
  }
}

function ensureDay(days, date) {
  if (!days.has(date)) {
    days.set(date, {
      date,
      isCycleStart: false,
    })
  }

  return days.get(date)
}

function addDays(date, days) {
  return LocalDate.parse(date).plusDays(days).toString()
}
