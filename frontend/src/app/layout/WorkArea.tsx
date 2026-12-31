import { AccountsView } from '@/features/accounts/AccountsView'
import { BackupListView } from '@/features/backup/BackupListView'
import { CompareView } from '@/features/compare/CompareView'
import { ConsoleView } from '@/features/console/ConsoleView'
import { DiagramView } from '@/features/diagram/DiagramView'
import { QueryWorkspace } from '@/features/editor/QueryWorkspace'
import { LogView } from '@/features/log/LogView'
import { MonitorView } from '@/features/monitor/MonitorView'
import { ObjectListView } from '@/features/objects/ObjectListView'
import { AutomationView } from '@/features/schedule/AutomationView'
import { BucketView } from '@/features/storage/BucketView'
import { SourceEditor } from '@/features/schema/SourceEditor'
import { TableDesigner } from '@/features/schema/TableDesigner'
import { FindInSchemaView } from '@/features/search/FindInSchemaView'
import { TableDataView } from '@/features/table/TableDataView'
import { Empty } from '@/shared/ui/Empty'
import { HeaderSlotProvider } from '@/shared/ui/HeaderSlot'
import { databaseKey, useConnectionsStore } from '@/stores/connections'
import { useTabsStore } from '@/stores/tabs'

import type { ShellActions } from './shell'
import { StartPage } from './StartPage'
import { TabBar } from './TabBar'
import { TabContext } from './TabContext'

const NO_DATABASES: string[] = []

/**
 * `identity` is the Classic layout's: tabs that say which connection and environment they are on,
 * and the context line under them (`TabContext`). See docs/features/shell.md.
 */
export function WorkArea({
  actions,
  identity = false,
}: {
  actions: ShellActions
  identity?: boolean
}) {
  const { onNewQuery } = actions
  const activeTab = useTabsStore((s) => s.tabs.find((t) => t.id === s.activeId) ?? null)
  const sessionId = useConnectionsStore((s) =>
    activeTab ? (s.sessions[activeTab.profileId]?.id ?? null) : null,
  )
  const databases = useConnectionsStore((s) =>
    activeTab ? (s.databases[activeTab.profileId] ?? NO_DATABASES) : NO_DATABASES,
  )
  const engine = useConnectionsStore((s) =>
    activeTab ? (s.profiles.find((p) => p.id === activeTab.profileId)?.engine ?? '') : '',
  )
  const schemas = useConnectionsStore((s) =>
    activeTab
      ? (s.schemas[databaseKey(activeTab.profileId, activeTab.namespace.database)] ?? NO_DATABASES)
      : NO_DATABASES,
  )

  return (
    <HeaderSlotProvider>
      <div className="arrive-work flex h-full min-h-0 flex-col">
        <TabBar onNewQuery={onNewQuery} identity={identity} />
        <div className="card flex min-h-0 flex-1 flex-col bg-canvas">
          {identity ? <TabContext /> : null}

          <div className="min-h-0 flex-1">
            {activeTab === null ? (
              <StartPage
                onOpenConnection={actions.onOpenConnection}
                onNewConnection={actions.onNewConnection}
                onDraftConnection={actions.onDraftConnection}
                onNewStore={actions.onNewStore}
                onNewQuery={onNewQuery}
              />
            ) : activeTab.kind === 'table' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to load the table." />
              ) : (
                <TableDataView
                  key={activeTab.id}
                  tabId={activeTab.id}
                  sessionId={sessionId}
                  profileId={activeTab.profileId}
                  namespace={activeTab.namespace}
                  table={activeTab.table}
                />
              )
            ) : activeTab.kind === 'bucket' ? (
              // The one kind of tab whose connection is not in `useConnectionsStore` at all: an object
              // store is a second kind of connection, so the view reads its own session — which is why
              // this branch comes before every one that uses `sessionId`.
              <BucketView key={activeTab.id} tab={activeTab} />
            ) : activeTab.kind === 'objects' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to list its tables." />
              ) : (
                <ObjectListView
                  key={activeTab.id}
                  sessionId={sessionId}
                  profileId={activeTab.profileId}
                  namespace={activeTab.namespace}
                />
              )
            ) : activeTab.kind === 'backups' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to read its backups." />
              ) : (
                <BackupListView
                  key={activeTab.id}
                  sessionId={sessionId}
                  profileId={activeTab.profileId}
                  namespace={activeTab.namespace}
                />
              )
            ) : activeTab.kind === 'accounts' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to read its users." />
              ) : (
                <AccountsView key={activeTab.id} tab={activeTab} sessionId={sessionId} />
              )
            ) : activeTab.kind === 'monitor' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to watch its server." />
              ) : (
                <MonitorView key={activeTab.id} tab={activeTab} sessionId={sessionId} />
              )
            ) : activeTab.kind === 'diagram' ? (
              // The picture is this machine's and survives a connection going down, but the fields and
              // the lines in it are the catalogue's — so a shut connection is a diagram of empty boxes,
              // and saying so is honester than drawing one.
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to draw its tables." />
              ) : (
                <DiagramView key={activeTab.id} tab={activeTab} />
              )
            ) : activeTab.kind === 'console' ? (
              <ConsoleView
                key={activeTab.id}
                tab={activeTab}
                sessionId={sessionId}
                databases={databases}
                schemas={schemas}
                engine={engine}
              />
            ) : activeTab.kind === 'log' ? (
              // It belongs to no connection and needs none: what it holds has already run.
              <LogView key={activeTab.id} />
            ) : activeTab.kind === 'automation' ? (
              // It belongs to no connection either: a job names the one it dials, and the list holds
              // jobs on all of them — including connections nobody has opened today.
              <AutomationView key={activeTab.id} />
            ) : activeTab.kind === 'compare' ? (
              <CompareView key={activeTab.id} tab={activeTab} />
            ) : activeTab.kind === 'find' ? (
              // Its own pickers say which connection it searches, so it is drawn whether or not the one
              // it opened on is still open: the reader points it at another rather than being sent back
              // to the tree.
              <FindInSchemaView key={activeTab.id} tab={activeTab} />
            ) : activeTab.kind === 'design' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to read the table." />
              ) : (
                <TableDesigner
                  key={activeTab.id}
                  tabId={activeTab.id}
                  profileId={activeTab.profileId}
                  namespace={activeTab.namespace}
                  table={activeTab.table}
                />
              )
            ) : activeTab.kind === 'source' ? (
              sessionId === null ? (
                <Empty title="Not connected" hint="Reconnect this connection to read the definition." />
              ) : (
                <SourceEditor
                  key={activeTab.id}
                  tabId={activeTab.id}
                  sessionId={sessionId}
                  profileId={activeTab.profileId}
                  namespace={activeTab.namespace}
                  source={activeTab.ref}
                  creating={activeTab.creating}
                />
              )
            ) : (
              <QueryWorkspace
                key={activeTab.id}
                tab={activeTab}
                sessionId={sessionId}
                databases={databases}
                schemas={schemas}
                engine={engine}
              />
            )}
          </div>
        </div>
      </div>
    </HeaderSlotProvider>
  )
}
