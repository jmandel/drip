import { buildQrRuns } from '../components/settings/data-management/QrCode'

describe('QR code rendering helper', () => {
  test('builds dark module runs for a SMART Health Link viewer URL', () => {
    const qr = buildQrRuns('https://periodicity.fhir.me/#shlink:/demo')

    expect(qr.moduleCount).toBeGreaterThan(0)
    expect(qr.rows).toHaveLength(qr.moduleCount)
    expect(qr.rows.some((row) => row.length > 0)).toBe(true)
    expect(
      qr.rows.flat().every((run) => run.start >= 0 && run.length > 0)
    ).toBe(true)
  })
})
