import React from 'react'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'

import { buildSampleCycleDays } from '../../../lib/fhir-sharing/sample-data'
import {
  tryToImportWithoutDelete,
  updateCycleStartsForAllCycleDays,
} from '../../../db'
import { showToast } from '../../helpers/general'

import AppText from '../../common/app-text'
import Button from '../../common/button'
import Segment from '../../common/segment'

const SeedSampleData = ({ setIsLoading }) => {
  const { t } = useTranslation(null, {
    keyPrefix: 'sideMenu.settings.data.sampleData',
  })

  const confirmImport = () => {
    Alert.alert(t('title'), t('text'), [
      {
        text: t('cancel'),
        style: 'cancel',
      },
      {
        text: t('button'),
        onPress: importSampleData,
      },
    ])
  }

  const importSampleData = () => {
    try {
      setIsLoading(true)
      tryToImportWithoutDelete(buildSampleCycleDays())
      updateCycleStartsForAllCycleDays()
      showToast(t('success'))
    } catch (err) {
      Alert.alert(t('errorTitle'), err.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Segment title={t('title')}>
      <AppText>{t('text')}</AppText>
      <Button isCTA onPress={confirmImport}>
        {t('button')}
      </Button>
    </Segment>
  )
}

SeedSampleData.propTypes = {
  setIsLoading: PropTypes.func.isRequired,
}

export default SeedSampleData
