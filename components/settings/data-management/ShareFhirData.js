import React from 'react'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'

import {
  getCycleDaysSortedByDate,
  mapRealmObjToJsObj,
} from '../../../db'
import { buildPeriodTrackingBundle } from '../../../lib/fhir-sharing/fhir-bundle'
import { createSmartHealthLink } from '../../../lib/fhir-sharing/smart-health-link'
import { openViewer } from '../../../lib/fhir-sharing/open-viewer'

import AppText from '../../common/app-text'
import Button from '../../common/button'
import Segment from '../../common/segment'

const ShareFhirData = ({ setIsLoading }) => {
  const { t } = useTranslation(null, {
    keyPrefix: 'sideMenu.settings.data.fhirShare',
  })

  const share = async () => {
    try {
      setIsLoading(true)
      const cycleDays = mapRealmObjToJsObj(getCycleDaysSortedByDate())

      if (cycleDays.length === 0) {
        throw new Error(t('error.noData'))
      }

      const bundle = buildPeriodTrackingBundle(cycleDays)
      const { viewerUrl } = await createSmartHealthLink(bundle)
      await openViewer(viewerUrl)
    } catch (err) {
      Alert.alert(t('error.title'), err.message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Segment title={t('title')}>
      <AppText>{t('text')}</AppText>
      <Button isCTA onPress={share}>
        {t('button')}
      </Button>
    </Segment>
  )
}

ShareFhirData.propTypes = {
  setIsLoading: PropTypes.func.isRequired,
}

export default ShareFhirData
