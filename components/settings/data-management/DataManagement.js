import React, { useState } from 'react'

import AppLoadingView from '../../common/app-loading'
import AppPage from '../../common/app-page'
import DeleteData from './DeleteData'
import ImportData from './ImportData'
import ExportData from './ExportData'
import SeedSampleData from './SeedSampleData'
import ShareFhirData from './ShareFhirData'
import SmartHealthLinkModal from './SmartHealthLinkModal'

const DataManagement = () => {
  const [isLoading, setIsLoading] = useState(false)
  const [fhirShareUrl, setFhirShareUrl] = useState(null)

  const [isPasswordConfirmationOpen, setIsPasswordConfirmationOpen] =
    useState(false)

  const openPasswordConfirmation = () => {
    setIsPasswordConfirmationOpen(true)
  }

  const closePasswordConfirmation = () => {
    setIsPasswordConfirmationOpen(false)
  }

  if (isLoading) return <AppLoadingView />

  return (
    <AppPage>
      <ExportData
        closePasswordConfirmation={closePasswordConfirmation}
        setIsLoading={setIsLoading}
      />
      <SeedSampleData setIsLoading={setIsLoading} />
      <ShareFhirData
        onShareCreated={setFhirShareUrl}
        setIsLoading={setIsLoading}
      />
      <ImportData
        closePasswordConfirmation={closePasswordConfirmation}
        setIsLoading={setIsLoading}
      />
      <DeleteData
        openPasswordConfirmation={openPasswordConfirmation}
        closePasswordConfirmation={closePasswordConfirmation}
        isPasswordConfirmationOpen={isPasswordConfirmationOpen}
        setIsLoading={setIsLoading}
      />
      {fhirShareUrl && (
        <SmartHealthLinkModal
          onClose={() => setFhirShareUrl(null)}
          viewerUrl={fhirShareUrl}
        />
      )}
    </AppPage>
  )
}

export default DataManagement
