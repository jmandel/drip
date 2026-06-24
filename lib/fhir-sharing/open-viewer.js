import { Clipboard, Linking } from 'react-native'
import Share from 'react-native-share'

const SHARE_TITLE = 'FHIR SMART Health Link viewer'

export function copyViewerLink(viewerUrl) {
  Clipboard.setString(viewerUrl)
}

export async function shareViewerLink(viewerUrl) {
  await Share.open({
    title: SHARE_TITLE,
    message: viewerUrl,
    url: viewerUrl,
    failOnCancel: false,
  })
}

export async function openViewer(viewerUrl) {
  try {
    await Linking.openURL(viewerUrl)
  } catch (err) {
    await shareViewerLink(viewerUrl)
  }
}
