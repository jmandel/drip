import { Linking } from 'react-native'
import Share from 'react-native-share'

export async function openViewer(viewerUrl) {
  try {
    await Linking.openURL(viewerUrl)
  } catch (err) {
    await Share.open({
      title: 'FHIR SMART Health Link viewer',
      message: viewerUrl,
      url: viewerUrl,
      failOnCancel: false,
    })
  }
}
