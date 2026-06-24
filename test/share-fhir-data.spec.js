describe('FHIR viewer opener', () => {
  afterEach(() => {
    jest.resetModules()
    jest.clearAllMocks()
  })

  test('opens the viewer URL directly when Android accepts it', async () => {
    const { Linking, Share, openViewer } = loadOpenViewer()

    Linking.openURL.mockResolvedValue()

    await openViewer('http://127.0.0.1:8787/viewer/#shlink:/demo')

    expect(Linking.openURL).toHaveBeenCalledWith(
      'http://127.0.0.1:8787/viewer/#shlink:/demo'
    )
    expect(Share.open).not.toHaveBeenCalled()
  })

  test('falls back to the Android share sheet if direct open fails', async () => {
    const { Linking, Share, openViewer } = loadOpenViewer()

    Linking.openURL.mockRejectedValue(new Error('No browser'))
    Share.open.mockResolvedValue()

    await openViewer('http://127.0.0.1:8787/viewer/#shlink:/demo')

    expect(Share.open).toHaveBeenCalledWith({
      title: 'FHIR SMART Health Link viewer',
      message: 'http://127.0.0.1:8787/viewer/#shlink:/demo',
      url: 'http://127.0.0.1:8787/viewer/#shlink:/demo',
      failOnCancel: false,
    })
  })
})

function loadOpenViewer() {
  const Linking = {
    openURL: jest.fn(),
  }
  const Share = {
    open: jest.fn(),
  }

  jest.doMock('react-native', () => ({ Linking }))
  jest.doMock('react-native-share', () => Share)

  const { openViewer } = require('../lib/fhir-sharing/open-viewer')

  return { Linking, Share, openViewer }
}
