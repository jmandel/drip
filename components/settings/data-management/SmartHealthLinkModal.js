import React from 'react'
import PropTypes from 'prop-types'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { copyViewerLink } from '../../../lib/fhir-sharing/open-viewer'
import { showToast } from '../../helpers/general'

import AppModal from '../../common/app-modal'
import AppText from '../../common/app-text'
import Button from '../../common/button'
import QrCode from './QrCode'

import { Colors, Fonts, Sizes, Spacing } from '../../../styles'

const SmartHealthLinkModal = ({ viewerUrl, onClose }) => {
  const { t } = useTranslation(null, {
    keyPrefix: 'sideMenu.settings.data.fhirShare.modal',
  })
  const displayUrl = viewerUrl
    .replace(/^https?:\/\//, '')
    .replace(/#shlink:\/.+$/, '#shlink:/...')

  const copyLink = () => {
    copyViewerLink(viewerUrl)
    showToast(t('copied'))
  }

  return (
    <AppModal onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>{t('title')}</AppText>
        <AppText style={styles.text}>{t('text')}</AppText>
        <AppText numberOfLines={1} style={styles.link}>
          {displayUrl}
        </AppText>
        <Button isCTA onPress={copyLink}>
          {t('copy')}
        </Button>
        <View style={styles.qrContainer}>
          <QrCode size={180} value={viewerUrl} />
        </View>
      </ScrollView>
    </AppModal>
  )
}

SmartHealthLinkModal.propTypes = {
  onClose: PropTypes.func.isRequired,
  viewerUrl: PropTypes.string.isRequired,
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    paddingHorizontal: Spacing.large,
    paddingBottom: Spacing.large,
  },
  title: {
    color: Colors.purple,
    fontFamily: Fonts.bold,
    fontSize: Sizes.subtitle,
    marginBottom: Spacing.small,
    textAlign: 'center',
  },
  text: {
    marginBottom: Spacing.small,
    textAlign: 'center',
  },
  qrContainer: {
    backgroundColor: 'white',
    borderColor: Colors.greyLight,
    borderWidth: 1,
    marginTop: Spacing.base,
    marginBottom: Spacing.base,
    padding: Spacing.small,
  },
  link: {
    color: Colors.grey,
    fontSize: Sizes.footnote,
    marginTop: Spacing.tiny,
    textAlign: 'center',
  },
})

export default SmartHealthLinkModal
