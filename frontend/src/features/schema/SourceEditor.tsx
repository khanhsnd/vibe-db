import { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Save } from 'lucide-react'

import type { Namespace } from '@/bridge/connections'
import { AppError, toAppError } from '@/bridge/errors'
import { CALLABLE_KINDS, NEW_SOURCE, schema, type SourceRef } from '@/bridge/schema'
import { NO_DIAGNOSTICS } from '@/features/editor/diagnostics'
import { EditorPane } from '@/features/editor/EditorPane'
import { useQuerySchema } from '@/features/editor/useQuerySchema'
import { ResultGrid } from '@/features/results/ResultGrid'
import { ResultTabs } from '@/features/results/ResultTabs'
import { Banner } from '@/shared/ui/Banner'
import { Button } from '@/shared/ui/Button'
import { Empty } from '@/shared/ui/Empty'
import { useConnectionsStore } from '@/stores/connections'
import { useTabDraft } from '@/stores/drafts'
import { snippetsFor, useSnippetsStore } from '@/stores/snippets'
import { SOURCE_NOUN, useTabsStore } from '@/stores/tabs'

import { changeRows } from './designerRows'
import { RoutineRunner } from './RoutineRunner'
import { useRoutineCall } from './useRoutineCall'

interface SourceEditorProps {
  /** The tab this editor fills, which its own Save turns from a new object into that object. */
  tabId: string
  sessionId: string
  profileId: string
  namespace: Namespace
  /** Which view, routine or trigger is being edited. */
  source: SourceRef
  /** Whether it is being declared rather than altered — see `SourceTab.creating`. */
  creating: boolean
}

/**
 * A view's, a routine's or a trigger's definition, edited as the statement it is. It is
 * `TableDesigner`'s counterpart for the objects a grid of fields could never describe: a view is a
 * query, and a routine and a trigger are both programs.
 *
 * **The buffer is the whole `CREATE` statement**, as the server answered with it, and it travels
 * back verbatim. That is what makes a routine body work with no `DELIMITER` anywhere: a definition
 * is *one* statement however many semicolons are inside it, and nothing on this side ever reads
 * that text — where a statement ends is the driver's, and this never asks.
 *
 * **Save replaces by dropping first.** There is no transaction around DDL, so what protects the
 * reader is seeing it: the Changes pane is `PreviewSource`, which is the very list `SaveSource`
 * runs, and it says `DROP …` in as many words before anything happens.
 */
export function SourceEditor({
  tabId,
  sessionId,
  profileId,
  namespace,
  source,
  creating,
}: SourceEditorProps) {
  const engine = useConnectionsStore(
    (s) => s.profiles.find((profile) => profile.id === profileId)?.engine ?? '',
  )
  const changeSchema = useConnectionsStore((s) => s.changeSchema)
  const declared = useTabsStore((s) => s.declared)

  // A definition is written in the same editor a query is, so it is offered the same snippets — a
  // body is where a kept `CASE` or a kept join earns its name most. Memoised because the editor
  // reconfigures its language whenever the list changes.
  const library = useSnippetsStore((s) => s.library)
  const offered = useMemo(() => snippetsFor(library, engine), [library, engine])

  // The buffer is the tab's rather than this component's: only the tab in front is mounted, and a
  // glance at another one would otherwise re-read the definition over every unsaved line of it.
  const [definition, setDefinition] = useTabDraft<string | null>(tabId, 'definition', null)
  // Which object the buffer was read for, so coming back to the tab reads nothing — and a Save that
  // turns `creating` off, which names a different object, reads it afresh.
  const [readFor, setReadFor] = useTabDraft<string | null>(tabId, 'readFor', null)
  const [statements, setStatements] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  // The Run pane's state is the *tab's* rather than that pane's, because only one pane is mounted
  // at a time: a reader who looks at the definition and comes back would otherwise find the
  // arguments they typed blank and the answer gone. A definition that is not called at all — a
  // view, a trigger, an object that is not on the server yet — asks the catalogue nothing.
  const callable = CALLABLE_KINDS.includes(source.kind) && !creating
  const call = useRoutineCall(sessionId, namespace, source, callable)

  // The same tables the query editor completes against, reaching the same way into the namespaces
  // beside this one: a view's body is a query, and a query is what completion is for.
  const querySchema = useQuerySchema(profileId, namespace, engine, definition ?? '')

  // A new object opens on the engine's own skeleton and an existing one on the server's own words.
  // Both are a *read*, and neither is spelled here — see `driver.Schema.NewSource` and `Source`.
  //
  // A Save turns `creating` off, so this runs again and the buffer becomes the server's own
  // spelling of what was just declared. That is the same thing the table designer does after its
  // Save, and for the same reason: what the reader is looking at is what is there now.
  const load = useCallback(async () => {
    setError(null)
    try {
      const text = creating
        ? await schema.newSource(sessionId, namespace, source)
        : (await schema.loadSource(sessionId, namespace, source)).definition
      setDefinition(text)
    } catch (thrown) {
      setError(toAppError(thrown))
      setDefinition('')
    }
  }, [creating, sessionId, namespace, source])

  const object = JSON.stringify([creating, namespace, source])
  useEffect(() => {
    if (readFor === object) return
    setReadFor(object)
    void load()
  }, [object, readFor, setReadFor, load])

  // The preview follows the buffer, so what the Changes pane says is always what a Save would run
  // — the drop in front of it included, which is the whole reason that pane is there.
  useEffect(() => {
    if (definition === null) return

    let current = true
    schema
      .previewSource(sessionId, namespace, creating ? NEW_SOURCE : source, definition)
      .then((planned) => {
        if (current) setStatements(planned)
      })
      .catch(() => {
        if (current) setStatements([])
      })

    return () => {
      current = false
    }
  }, [sessionId, namespace, source, creating, definition])

  if (definition === null) {
    return <Empty title="Reading the definition…" hint={qualified(namespace, source.name)} />
  }

  const noun = SOURCE_NOUN[source.kind]
  const dirty = definition.trim() !== ''

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await changeSchema(profileId, { namespace }, (id) =>
        schema.saveSource(id, namespace, creating ? NEW_SOURCE : source, definition),
      )
      // The object exists now, so the next Save replaces it rather than declaring it a second
      // time and being refused for a name that is taken.
      if (creating) declared(tabId)
      // What it takes may have changed with what it does, so the Run pane is re-read — keeping the
      // values whose parameter is still there, which is what makes testing an edited body a Save
      // and a Run rather than a Save and a retype.
      void call.reload()
    } catch (thrown) {
      setError(toAppError(thrown))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line bg-bar px-2">
        {/* Save is the weight of the toolbar the moment there is anything to save, which here is
            anything at all: an empty buffer would leave the drop standing on its own. */}
        <Button
          variant={dirty ? 'primary' : 'subtle'}
          icon={<Save size={13} />}
          disabled={saving || !dirty}
          onClick={() => void save()}
        >
          {saving ? 'Saving…' : creating ? `Create ${noun}` : 'Save'}
        </Button>
        <Button
          variant="subtle"
          icon={<RefreshCw size={13} />}
          disabled={saving}
          onClick={() => void load()}
        >
          {creating ? 'Reset' : 'Refresh'}
        </Button>

        <div className="flex-1" />
        <span className="truncate rounded-md border border-line bg-canvas px-1.5 py-0.5 font-mono text-2xs text-faint">
          {qualified(namespace, source.name)}
        </span>
      </div>

      {error ? (
        <div className="shrink-0 px-2 pt-2">
          <Banner tone="danger" text={error.message} />
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        <ResultTabs
          panes={[
            {
              id: 'definition',
              label: 'Definition',
              content: (
                <EditorPane
                  value={definition}
                  schema={querySchema}
                  engine={engine}
                  library={offered}
                  review={NO_DIAGNOSTICS}
                  onChange={setDefinition}
                  onSelectionChange={noSelection}
                />
              ),
            },
            {
              id: 'changes',
              label: `Changes (${statements.length})`,
              content: <ResultGrid result={changeRows(statements)} />,
            },
            // A routine is the one kind of definition that is *called*, so it is the one kind with
            // a third pane. It is not offered on an object that has not been declared yet: there is
            // nothing on the server to call until the Save above has run, and the parameters are
            // read from the catalogue rather than out of the buffer.
            ...(callable
              ? [
                  {
                    id: 'run',
                    label: 'Run',
                    content: <RoutineRunner kind={source.kind} call={call} />,
                  },
                ]
              : []),
          ]}
        />
      </div>
    </div>
  )
}

// Nothing here acts on a selection — a definition runs whole or not at all, so there is no
// "run what is selected" for this editor to have.
const noSelection = () => {}

const qualified = (ns: Namespace, name: string) =>
  `${ns.schema === '' ? ns.database : `${ns.database}.${ns.schema}`}.${name}`
