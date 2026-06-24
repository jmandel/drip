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

  test('shares the viewer URL on request', async () => {
    const { Share, shareViewerLink } = loadOpenViewer()

    Share.open.mockResolvedValue()

    await shareViewerLink('https://periodicity.fhir.me/#shlink:/demo')

    expect(Share.open).toHaveBeenCalledWith({
      title: 'FHIR SMART Health Link viewer',
      message: 'https://periodicity.fhir.me/#shlink:/demo',
      url: 'https://periodicity.fhir.me/#shlink:/demo',
      failOnCancel: false,
    })
  })

  test('copies the viewer URL to the clipboard', () => {
    const { Clipboard, copyViewerLink } = loadOpenViewer()

    copyViewerLink('https://periodicity.fhir.me/#shlink:/demo')

    expect(Clipboard.setString).toHaveBeenCalledWith(
      'https://periodicity.fhir.me/#shlink:/demo'
    )
  })
})

function loadOpenViewer() {
  const Clipboard = {
    setString: jest.fn(),
  }
  const Linking = {
    openURL: jest.fn(),
  }
  const Share = {
    open: jest.fn(),
  }

  jest.doMock('react-native', () => ({ Clipboard, Linking }))
  jest.doMock('react-native-share', () => Share)

  const {
    copyViewerLink,
    openViewer,
    shareViewerLink,
  } = require('../lib/fhir-sharing/open-viewer')

  return {
    Clipboard,
    Linking,
    Share,
    copyViewerLink,
    openViewer,
    shareViewerLink,
  }
}
