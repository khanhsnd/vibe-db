import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { engineInfo, namespaceOf } from '@/bridge/connections'
import type { HistoryEntry } from '@/bridge/history'
import { needsConfirming, queries, type ScriptReview } from '@/bridge/query'
import { emptySnippet, type Snippet, type SnippetInput } from '@/bridge/snippets'
import { inDialog, useClaimF5 } from '@/features/results/refreshKeys'
import { SnippetDialog } from '@/features/snippets/SnippetDialog'
import { BusyBar } from '@/shared/ui/BusyBar'
import { Split, SplitHandle, SplitPanel } from '@/shared/ui/Split'
import { useConnectionsStore } from '@/stores/connections'
import { IDLE_RUN, useQueriesStore } from '@/stores/queries'
import { snippetsFor, useSnippetsStore } from '@/stores/snippets'
import { useTabsStore, type QueryTab } from '@/stores/tabs'

import { EditorPane, type EditorHandle } from './EditorPane'
import { linksOf, type NameLink } from './links'
import { columnsFound, tableOf } from './names'
import { QueryOutput } from './QueryOutput'
import { QueryToolbar } from './QueryToolbar'
import { RenameLocalDialog, type RenamingLocal } from './RenameLocalDialog'
import { RunGuard } from './RunGuard'
import { ScriptProblems } from './ScriptProblems'
import { useOpenNamed } from './useOpenNamed'
import { useNameWarnings } from './useNameWarnings'
import { useQuerySchema } from './useQuerySchema'
import { useScriptReview } from './useScriptReview'

/** The statements that may leave a namespace holding other tables, or other columns, than it did. */
const RESHAPES = new Set(['create', 'alter', 'drop', 'rename', 'call', 'exec', 'execute', 'do'])

interface QueryWorkspaceProps {
  tab: QueryTab
  sessionId: string | null
  databases: string[]
  schemas: string[]
  engine: string
}

export function QueryWorkspace({
  tab,
  sessionId,
  databases,
  schemas,
  engine,
}: QueryWorkspaceProps) {
  const run = useQueriesStore((s) => s.runs[tab.id] ?? IDLE_RUN)
  const execute = useQueriesStore((s) => s.execute)
  const rerun = useQueriesStore((s) => s.rerun)
  const freshen = useConnectionsStore((s) => s.freshenTableSchemas)
  const cancel = useQueriesStore((s) => s.cancel)
  const editQuery = useTabsStore((s) => s.editQuery)
  const retarget = useTabsStore((s) => s.retarget)

  const { hasSchemas } = engineInfo(engine)
  const { database, schema } = tab.namespace

  // The tables completion offers — this tab's namespace, and every other one the script joins to.
  const querySchema = useQuerySchema(tab.profileId, tab.namespace, engine, tab.sql)

  /**
   * The snippets this editor offers by name. It is memoised because the editor reconfigures its
   * language whenever this changes, and a fresh array every render would reconfigure on every one.
   */
  const library = useSnippetsStore((s) => s.library)
  const offered = useMemo(() => snippetsFor(library, engine), [library, engine])

  // A selection narrows what runs, the way every other client works. It is a ref because
  // dragging over the text would otherwise re-render the whole workspace.
  const selection = useRef('')

  // The editor answers one question from outside: show me that offset. It is what makes the
  // problems strip worth clicking.
  const editor = useRef<EditorHandle>(null)

  const hasText = tab.sql.trim() !== ''
  const canRun = sessionId !== null && hasText

  // What the whole buffer says about itself, on its own clock: it is what the editor underlines
  // and what the strip under it reports, and it follows the buffer rather than the selection so
  // the reader is warned about a statement before they think to select it.
  const review = useScriptReview(sessionId, tab.sql)
  const names = useNameWarnings(
    sessionId,
    tab.profileId,
    tab.namespace,
    hasSchemas,
    review,
    querySchema,
  )
  const marks = useMemo(
    () => ({ statements: review.statements, problems: review.problems, names }),
    [review, names],
  )

  const openTable = useOpenNamed(tab, engine, querySchema)
  const links = useMemo(
    () =>
      linksOf(
        review,
        columnsFound(review.bare, querySchema, tab.namespace, hasSchemas),
        (name) => tableOf(name, querySchema, tab.namespace, hasSchemas) !== null,
      ),
    [review, querySchema, tab.namespace, hasSchemas],
  )

  const follow = ({ to }: NameLink) => {
    if ('offset' in to) editor.current?.reveal(to.offset)
    else openTable(to.table)
  }

  /**
   * The alias or `WITH` name being renamed, and non-null exactly while its dialog is up. The buffer is
   * read again here rather than off the debounced review, which may be a letter behind the caret.
   */
  const [renaming, setRenaming] = useState<RenamingLocal | null>(null)

  const renameAt = (offset: number) => {
    if (sessionId === null) return
    const sql = tab.sql
    void queries
      .review(sessionId, sql)
      .then(({ locals }) => {
        const local = locals.find((one) =>
          [one, ...one.uses].some((at) => at.start <= offset && offset <= at.end),
        )
        if (local !== undefined) setRenaming({ sessionId, sql, local })
      })
      .catch(() => {})
  }

  /**
   * The run the guard is asking about, and non-null exactly while it is asking. It carries the text
   * it reviewed, so what the reader confirms is what was put in front of them however the selection
   * has moved since — and whether a plan was asked for, since **Explain runs the statement too** and
   * must therefore be confirmed like any other run.
   */
  const [asking, setAsking] = useState<{
    review: ScriptReview
    sql: string
    explain: boolean
  } | null>(null)

  const send = (sql: string, explain: boolean) => {
    if (sessionId === null) return
    void execute(tab.id, sessionId, {
      database,
      schema,
      sql,
      maxRows: tab.rowLimit,
      explain,
    }).then(() => {
      // A script may have made or dropped what completion offers and what a name is checked
      // against, and only the server knows which.
      if (review.statements.some((one) => RESHAPES.has(one.keyword))) {
        void freshen(tab.profileId, tab.namespace, 0)
      }
    })
  }

  /**
   * Execute or Explain, with the one question that stands between the reader and a statement they
   * cannot take back. Both go through it: Explain reads a plan **and runs the statement**, so a
   * `DELETE` explained is a `DELETE` done, and the guard is what says so first.
   *
   * What is asked about is reviewed **here and now** rather than read off the strip: the strip
   * follows the whole buffer on a debounce, and what runs may be a *selection* made since.
   */
  const start = (explain: boolean) => {
    if (!canRun || sessionId === null) return

    const sql = selection.current.trim() || tab.sql

    void queries
      .review(sessionId, sql)
      .then((review) => {
        if (needsConfirming(review).length === 0) {
          send(sql, explain)
          return
        }
        setAsking({ review, sql, explain })
      })
      // A review that cannot be had is not a reason to refuse to run: the reader asked, and the
      // server is still the thing that decides. It is the guard that is missing, not the query.
      .catch(() => send(sql, explain))
  }

  const confirmRun = () => {
    if (asking === null) return

    send(asking.sql, asking.explain)
    setAsking(null)
  }

  /**
   * Lays the buffer out. The whole buffer, never the selection: a statement pulled out of its
   * script, re-indented and put back would be indented against nothing.
   */
  const format = useCallback(() => {
    if (sessionId === null || tab.sql.trim() === '') return
    const asked = tab.sql
    void queries
      .format(sessionId, asked)
      .then((laid) => {
        // The answer is a layout of the text that was sent. Anything typed while it was on its way
        // would be overwritten by it, so it is put in only if the buffer still holds that text.
        const now = useTabsStore.getState().tabs.find((one) => one.id === tab.id)
        if (now?.kind !== 'query' || now.sql !== asked || laid === asked) return
        editQuery(tab.id, { sql: laid })
      })
      .catch(() => {})
  }, [editQuery, sessionId, tab.id, tab.sql])

  // Refresh replays the statement that produced the rows on screen, not whatever the
  // editor holds now, so applying an edit cannot silently run something else.
  const refresh = useCallback(() => {
    if (sessionId !== null) void rerun(tab.id, sessionId)
  }, [rerun, tab.id, sessionId])

  // The same replay, but for as many rows as the pager needs. The toolbar's own Limit is left
  // alone: it sizes the *next* Execute, not the result already on screen.
  const fetchRows = useCallback(
    (maxRows: number) => {
      if (sessionId !== null) void rerun(tab.id, sessionId, maxRows)
    },
    [rerun, tab.id, sessionId],
  )

  /**
   * A statement picked out of the History pane takes the editor **and the namespace it ran in**: a
   * statement names tables of one database, and one run against another would fail on names that
   * are not there. The editor's own undo is what puts back whatever was being typed.
   */
  const pickHistory = (entry: HistoryEntry) => {
    editQuery(tab.id, { sql: entry.sql })
    if (entry.database !== '') retarget(tab.id, namespaceOf(entry.database, entry.schema))
  }

  /**
   * A snippet picked out of the library goes in **at the caret** rather than over the buffer, which is
   * the whole difference between it and a history entry: a history entry is a statement that ran and
   * is put back whole, and a snippet is a piece meant to be built with. Its `${…}` fields are live,
   * so `Tab` walks them exactly as it does for one reached by typing its name.
   */
  const pickSnippet = (one: Snippet) => editor.current?.insert(one.body)

  /**
   * The snippet dialog's draft, and non-null exactly while it is up. **Save Snippet** opens it on
   * whatever is selected, falling back to the whole buffer — the same text Execute would run — so
   * naming the statement in front of you is one press and no copying.
   */
  const [naming, setNaming] = useState<SnippetInput | null>(null)

  const nameThis = () => {
    const body = selection.current.trim() || tab.sql.trim()
    if (body === '') return
    setNaming({ ...emptySnippet(engine), body })
  }

  // Both shortcuts are bound on the window, because F5 reloads the WebView whenever focus sits
  // outside this panel. The ref keeps the listeners off the keystroke path.
  // F5 is Execute here rather than the result's Refresh, which keeps Ctrl+R.
  useClaimF5()

  const latest = useRef({ start, format })
  latest.current = { start, format }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey

      // A key pressed inside a dialog — Save Snippet, Settings, a connection's — is that dialog's,
      // and running the whole buffer behind it is the last thing it should do. F5 still does not
      // reload the WebView.
      if (event.key === 'F5') event.preventDefault()
      if (inDialog()) return

      if (modifier && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        latest.current.format()
        return
      }
      if (event.key === 'F5' || (event.key === 'Enter' && modifier)) {
        event.preventDefault()
        latest.current.start(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <QueryToolbar
        sessionId={sessionId}
        engine={engine}
        databases={databases}
        schemas={schemas}
        namespace={tab.namespace}
        hasSchemas={hasSchemas}
        rowLimit={tab.rowLimit}
        running={run.running}
        canRun={canRun}
        hasText={hasText}
        onNamespaceChange={(namespace) => retarget(tab.id, namespace)}
        onRowLimitChange={(rowLimit) => editQuery(tab.id, { rowLimit })}
        onExecute={() => start(false)}
        onExplain={() => start(true)}
        onFormat={format}
        onSaveSnippet={nameThis}
        onStop={() => cancel(tab.id)}
      />

      {/* Under the toolbar and over both halves of the tab, because a run belongs to the tab and
          not to the pane its rows will land in: a reader watching the editor sees it as readily as
          one watching the grid. */}
      {run.running ? <BusyBar label="Running…" /> : null}

      <Split
        id="vibe-db.workarea"
        orientation="vertical"
        panelIds={['editor', 'output']}
        className="min-h-0 flex-1"
      >
        <SplitPanel id="editor" defaultSize="38%" minSize="15%">
          <div className="flex h-full min-h-0 flex-col">
            <div className="min-h-0 flex-1">
              <EditorPane
                ref={editor}
                value={tab.sql}
                schema={querySchema}
                engine={engine}
                library={offered}
                review={marks}
                links={links}
                reviewed={review.of}
                onFollow={follow}
                onRename={renameAt}
                onChange={(sql) => editQuery(tab.id, { sql })}
                onSelectionChange={(selected) => {
                  selection.current = selected
                }}
              />
            </div>
            <ScriptProblems
              review={review}
              names={names}
              onReveal={(offset) => editor.current?.reveal(offset)}
            />
          </div>
        </SplitPanel>

        <SplitHandle orientation="vertical" />

        <SplitPanel id="output" defaultSize="62%" minSize="20%">
          <QueryOutput
            tabId={tab.id}
            run={run}
            sessionId={sessionId}
            profileId={tab.profileId}
            engine={engine}
            onRefresh={refresh}
            onFetch={fetchRows}
            onStop={() => cancel(tab.id)}
            onPickHistory={pickHistory}
            onPickSnippet={pickSnippet}
          />
        </SplitPanel>
      </Split>

      <RunGuard
        review={asking?.review ?? null}
        onCancel={() => setAsking(null)}
        onConfirm={confirmRun}
      />

      {renaming !== null ? (
        <RenameLocalDialog
          renaming={renaming}
          onClose={() => setRenaming(null)}
          onRename={(sql, edits) => editor.current?.apply(sql, edits)}
        />
      ) : null}

      {naming !== null ? (
        <SnippetDialog draft={naming} onClose={() => setNaming(null)} />
      ) : null}
    </div>
  )
}
