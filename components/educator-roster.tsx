'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { DirectorySearchBar } from '@/components/directory-search-bar'
import { EducatorRosterLogin } from '@/components/educator-roster-login'
import { PhoneEncryptionButton, PhoneEncryptionPanel, PhoneEncryptionStatus } from '@/components/phone-encryption-check'
import { PhoneMigrationPanel } from '@/components/phone-migration-panel'
import { RosterPlayerBrowser } from '@/components/roster-player-browser'
import { RosterPlayerSearchResults } from '@/components/roster-player-search-results'
import { useDirectoryNavigation } from '@/components/use-directory-navigation'
import { useEducatorRosterAccess } from '@/components/use-educator-roster-access'
import { usePhoneEncryptionDiagnostics } from '@/components/use-phone-encryption-diagnostics'
import { useRosterPlayerList } from '@/components/use-roster-player-list'
import { canShowAddProfile, type EducatorIdentity, type EducatorSessionStatus } from '@/lib/educator-roster'

const EducatorDirectory = dynamic(() => import('@/components/educator-directory').then((module) => module.EducatorDirectory), {
  loading: () => <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Chargement de l’annuaire…</p>,
})
const EducatorAccountManagement = dynamic(() => import('@/components/educator-account-management').then((module) => module.EducatorAccountManagement), {
  loading: () => <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Chargement de la gestion des comptes…</p>,
})
const ModificationAudit = dynamic(() => import('@/components/modification-audit').then((module) => module.ModificationAudit), {
  loading: () => <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Chargement de l’historique…</p>,
})
const EducatorRosterDialogs = dynamic(() => import('@/components/educator-roster-dialogs').then((module) => module.EducatorRosterDialogs))

export function EducatorRoster({
  initialEducator = null,
  photoRevision = 0,
  onSessionStatusChange,
  onEducatorChange,
  onLoginSuccess,
}: {
  initialEducator?: EducatorIdentity | null
  photoRevision?: number
  onSessionStatusChange?: (status: EducatorSessionStatus) => void
  onEducatorChange?: (educator: EducatorIdentity | null) => void
  onLoginSuccess?: () => void
}) {
  const access = useEducatorRosterAccess({ initialEducator, onSessionStatusChange, onEducatorChange, onLoginSuccess })
  const { educator, requestPending, authError, phoneEditing } = access
  const navigation = useDirectoryNavigation(educator?.role)
  const playerList = useRosterPlayerList(access.players, navigation.query)
  const diagnostics = usePhoneEncryptionDiagnostics()
  const [copiedLicense, setCopiedLicense] = useState<string | null>(null)

  if (!access.sessionChecked) {
    return (
      <section aria-live="polite" className="rounded-2xl border border-accent/50 bg-card p-6 text-center text-sm text-muted-foreground">
        Vérification de la connexion…
      </section>
    )
  }

  if (!educator) {
    return (
      <EducatorRosterLogin
        username={access.loginForm.username}
        password={access.loginForm.password}
        photoRevision={photoRevision}
        pending={requestPending}
        error={authError}
        onUsernameChange={access.loginForm.setUsername}
        onPasswordChange={access.loginForm.setPassword}
        onSubmit={access.loginForm.submit}
      />
    )
  }

  const isAdmin = educator.role === 'admin'
  /** Les éducateurs et les administrateurs peuvent ajouter des profils et vérifier le chiffrement. */
  const canWrite = isAdmin || educator.role === 'educator'

  if (access.migration.required) {
    return (
      <PhoneMigrationPanel
        isAdmin={isAdmin}
        backupConfirmed={access.migration.backupConfirmed}
        pending={requestPending}
        error={authError}
        onBackupConfirmedChange={access.migration.setBackupConfirmed}
        onMigrate={access.migration.run}
        directory={<EducatorDirectory canEdit={isAdmin} currentEducator={educator} photoRevision={photoRevision} />}
        encryptionCheck={canWrite && <PhoneEncryptionPanel diagnostics={diagnostics} />}
      />
    )
  }

  const copyLicense = (licenseNumber: string) => {
    navigator.clipboard.writeText(licenseNumber)
    setCopiedLicense(licenseNumber)
    setTimeout(() => setCopiedLicense(null), 2000)
  }

  const { searching, view } = navigation

  return (
    <section aria-label="Liste des éducateurs" className="flex flex-col gap-4">
      {authError && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm font-medium text-destructive">{authError}</p>
          <button
            type="button"
            onClick={() => void access.loadPhoneContacts()}
            disabled={requestPending}
            className="min-h-9 rounded-lg border border-accent/50 px-3 text-sm font-semibold text-primary disabled:opacity-50"
          >
            {requestPending ? 'Chargement…' : 'Réessayer'}
          </button>
        </div>
      )}
      {access.notice && <p role="status" className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{access.notice}</p>}

      <DirectorySearchBar
        role={educator.role}
        query={navigation.query}
        view={view}
        showAddProfile={canShowAddProfile(educator.role, view, navigation.query)}
        toolbar={canWrite && (
          <>
            <PhoneEncryptionButton diagnostics={diagnostics} />
            {!diagnostics.error && <PhoneEncryptionStatus diagnostics={diagnostics} />}
          </>
        )}
        alert={canWrite && diagnostics.error && <PhoneEncryptionStatus diagnostics={diagnostics} />}
        onQueryChange={navigation.setQuery}
        onViewChange={navigation.showView}
        onAddProfile={navigation.requestAddProfile}
      />

      {(view === 'educators' || searching) && (
        <div className="flex flex-col gap-2">
          <EducatorDirectory
            canEdit={isAdmin}
            canAdd={canWrite}
            searchQuery={navigation.query}
            searchTitle={searching ? 'Résultats éducateurs' : undefined}
            addRequest={navigation.educatorAddRequest}
            onAddRequestHandled={navigation.acknowledgeEducatorAddRequest}
            currentEducator={educator}
            photoRevision={photoRevision}
          />
        </div>
      )}

      {(view === 'players' || searching) && (
        <div className="flex flex-col gap-4">
          {searching ? (
            <RosterPlayerSearchResults
              players={playerList.matchingPlayers}
              phones={access.phones}
              isAdmin={isAdmin}
              requestPending={requestPending}
              onEditPhones={phoneEditing.open}
            />
          ) : (
            <RosterPlayerBrowser
              list={playerList}
              phones={access.phones}
              isAdmin={isAdmin}
              requestPending={requestPending}
              copiedLicense={copiedLicense}
              onEditPhones={phoneEditing.open}
              onCopyLicense={copyLicense}
            />
          )}
        </div>
      )}

      {view === 'accounts' && isAdmin && (
        <EducatorAccountManagement
          currentUsername={educator.username}
          photoRevision={photoRevision}
          addRequest={navigation.accountAddRequest}
          onAddRequestHandled={navigation.acknowledgeAccountAddRequest}
        />
      )}

      {view === 'audit' && isAdmin && <ModificationAudit />}

      {isAdmin && (navigation.addProfileChooserOpen || phoneEditing.editor) && (
        <EducatorRosterDialogs
          addProfileChooserOpen={navigation.addProfileChooserOpen}
          onCloseAddProfileChooser={navigation.closeAddProfileChooser}
          onChooseAddProfile={navigation.chooseAddProfile}
          phoneEditor={phoneEditing.editor}
          onClosePhoneEditor={phoneEditing.close}
          onSelectPhoneParent={phoneEditing.selectParent}
          onPhoneValueChange={phoneEditing.setValue}
          onChangePhoneParent={phoneEditing.resetParent}
          onSavePhone={() => void phoneEditing.save()}
          authError={authError}
          requestPending={requestPending}
        />
      )}
    </section>
  )
}
