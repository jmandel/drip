import React, { useMemo } from 'react'
import PropTypes from 'prop-types'
import { StyleSheet, View } from 'react-native'
import createQrCode from 'qrcode-generator'

export function buildQrRuns(value, quietZone = 4) {
  const qr = createQrCode(0, 'L')
  qr.addData(value)
  qr.make()

  const sourceCount = qr.getModuleCount()
  const moduleCount = sourceCount + quietZone * 2
  const rows = []

  for (let row = 0; row < moduleCount; row++) {
    const sourceRow = row - quietZone
    const runs = []
    let start = null

    for (let col = 0; col < moduleCount; col++) {
      const sourceCol = col - quietZone
      const isDark =
        sourceRow >= 0 &&
        sourceCol >= 0 &&
        sourceRow < sourceCount &&
        sourceCol < sourceCount &&
        qr.isDark(sourceRow, sourceCol)

      if (isDark && start === null) {
        start = col
      } else if (!isDark && start !== null) {
        runs.push({ start, length: col - start })
        start = null
      }
    }

    if (start !== null) {
      runs.push({ start, length: moduleCount - start })
    }

    rows.push(runs)
  }

  return { moduleCount, rows }
}

const QrCode = ({ value, size }) => {
  const { moduleCount, rows } = useMemo(() => buildQrRuns(value), [value])
  const cellSize = Math.max(2, Math.floor(size / moduleCount))
  const renderedSize = moduleCount * cellSize

  return (
    <View
      accessibilityLabel="SMART Health Link QR code"
      style={[
        styles.code,
        {
          height: renderedSize,
          width: renderedSize,
        },
      ]}
    >
      {rows.map((runs, row) =>
        runs.map((run) => (
          <View
            key={`${row}-${run.start}`}
            style={[
              styles.run,
              {
                height: cellSize,
                left: run.start * cellSize,
                top: row * cellSize,
                width: run.length * cellSize,
              },
            ]}
          />
        ))
      )}
    </View>
  )
}

QrCode.propTypes = {
  size: PropTypes.number,
  value: PropTypes.string.isRequired,
}

QrCode.defaultProps = {
  size: 250,
}

const styles = StyleSheet.create({
  code: {
    alignSelf: 'center',
    backgroundColor: 'white',
    overflow: 'hidden',
    position: 'relative',
  },
  run: {
    backgroundColor: 'black',
    position: 'absolute',
  },
})

export default QrCode
