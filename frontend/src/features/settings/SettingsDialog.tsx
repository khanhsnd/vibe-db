import { useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'

import { toAppError, type AppError } from '@/bridge/errors'
import { PAGE_SIZES, QUERY_ROW_LIMITS } from '@/bridge/rows'
import { updates, type UpdateInfo } from '@/bridge/update'
import { cn } from '@/lib/cn'
import { Button } from '@/shared/ui/Button'
import { Dialog } from '@/shared/ui/Dialog'
import { ErrorStrip } from '@/shared/ui/ErrorStrip'
import { Checkbox, Field, SelectInput } from '@/shared/ui/Field'
import { MAX_OPACITY, MIN_OPACITY } from '@/shared/theme/appearance'
import { STARTED_TRANSLUCENT, useSettingsStore, type Settings } from '@/stores/settings'

import { FontPicker } from './FontPicker'
import { LayoutPicker } from './LayoutPicker'

const SECTIONS = ['General', 'Editor', 'Records', 'Updates'] as const

type Section = (typeof SECTIONS)[number]

interface SectionProps {
  settings: Settings
  update: (part: Partial<Settings>) => void
}

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Every preference the reader has, behind the gear in the command bar: a rail of sections on the
 * left and the one in force on the right, which is the shape a reader already knows an options
 * dialog by. A pick is **applied as it is made** rather than behind an OK, because the app behind
 * the dialog is the preview — so the footer offers Restore Defaults and a way out, and nothing
 * that could leave a half-set state.
 */
export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const [section, setSection] = useState<Section>('General')
  const settings = useSettingsStore((s) => s.settings)
  const update = useSettingsStore((s) => s.update)
  const restoreDefaults = useSettingsStore((s) => s.restoreDefaults)

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Options"
      description="Applied as they are set, and kept for the next run."
      icon={<SlidersHorizontal size={15} />}
      width={720}
      bodyClassName="p-0"
      footer={
        <>
          <Button variant="subtle" onClick={restoreDefaults}>
            Restore Defaults
          </Button>
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </>
      }
    >
      <div className="flex min-h-[380px]">
        <nav className="w-40 shrink-0 border-r border-line bg-panel py-2">
          {SECTIONS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setSection(name)}
              className={cn(
                'block w-full px-3 py-1.5 text-left text-sm',
                name === section
                  ? 'bg-selected text-fg'
                  : 'text-muted hover:bg-hover hover:text-fg',
              )}
            >
              {name}
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1 px-4 py-3.5">
          {section === 'General' ? <General settings={settings} update={update} /> : null}
          {section === 'Editor' ? <Editor settings={settings} update={update} /> : null}
          {section === 'Records' ? <Records settings={settings} update={update} /> : null}
          {section === 'Updates' ? <Updates /> : null}
        </div>
      </div>
    </Dialog>
  )
}

function Updates() {
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)

  async function check() {
    setChecking(true)
    setError(null)
    try {
      setInfo(await updates.check())
    } catch (thrown) {
      setError(toAppError(thrown))
    } finally {
      setChecking(false)
    }
  }

  async function install() {
    setInstalling(true)
    setError(null)
    try {
      await updates.installWindows()
    } catch (thrown) {
      setError(toAppError(thrown))
      setInstalling(false)
    }
  }

  async function openRelease() {
    setError(null)
    try {
      await updates.openRelease()
    } catch (thrown) {
      setError(toAppError(thrown))
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Group title="Application update">
        <p className="text-sm text-muted">
          {info ? `Installed version ${info.currentVersion}` : 'Check the public release channel for the published version.'}
        </p>
        <div className="flex items-center gap-2">
          <Button onClick={check} disabled={checking || installing}>
            {checking ? 'Checking…' : 'Check for updates'}
          </Button>
          {info?.available && info.platform === 'windows' ? (
            <Button variant="primary" onClick={install} disabled={checking || installing}>
              {installing ? 'Downloading…' : `Update to ${info.latestVersion}`}
            </Button>
          ) : null}
        </div>
        {info?.development ? (
          <p className="text-xs text-muted">Development builds do not update themselves.</p>
        ) : null}
        {info && !info.development && !info.available ? (
          <p className="text-xs text-muted">You are on the published version.</p>
        ) : null}
        {info?.available && info.platform !== 'windows' ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted">
              Version {info.latestVersion} is available.
              {info.command ? (
                <>
                  {' '}
                  Update Homebrew installs with <code>{info.command}</code>.
                </>
              ) : null}
            </p>
            <Button variant="subtle" onClick={() => void openRelease()}>
              Open release page
            </Button>
          </div>
        ) : null}
        {error ? <ErrorStrip error={error} /> : null}
      </Group>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

function General({ settings, update }: SectionProps) {
  // On Windows 10 the window fades whole and a change applies at once; elsewhere a backdrop is fixed
  // when the window is created, so the slider waits for a window that was.
  const fadesWhole = useSettingsStore((s) => s.fadesWhole)
  const live = settings.translucent && (fadesWhole || STARTED_TRANSLUCENT)

  return (
    <div className="flex flex-col gap-5">
      <Group title="Layout">
        <LayoutPicker value={settings.layout} onChange={(layout) => update({ layout })} />
      </Group>

      <Group title="Appearance">
      <Field label="Theme" inline>
        {(controlId) => (
          <div className="w-32">
            <SelectInput
              id={controlId}
              value={settings.theme}
              onChange={(event) => update({ theme: event.target.value === 'light' ? 'light' : 'dark' })}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </SelectInput>
          </div>
          )}
        </Field>

        <Checkbox
          label="Translucent window"
          checked={settings.translucent}
          onChange={(event) => update({ translucent: event.target.checked })}
        />
        {!fadesWhole && settings.translucent !== STARTED_TRANSLUCENT ? (
          <p className="-mt-1 text-xs text-warn">Restart Vibe DB to apply this.</p>
        ) : null}

        <Field
          label="Opacity"
          hint={
            fadesWhole
              ? settings.translucent
                ? 'How opaque the whole window is, text included.'
                : 'Takes effect on a translucent window.'
              : live
                ? 'How much of the desktop shows through the window. Menus and dialogs stay solid.'
                : 'Takes effect on a translucent window.'
          }
        >
          {(controlId) => (
            <div className="flex items-center gap-3">
              <input
                id={controlId}
                type="range"
                min={MIN_OPACITY}
                max={MAX_OPACITY}
                step={5}
                value={settings.opacity}
                disabled={!live}
                onChange={(event) => update({ opacity: Number(event.target.value) })}
                className="w-56 accent-[var(--accent)] disabled:opacity-45"
              />
              <span className="w-10 text-right font-mono text-xs text-fg">{settings.opacity}%</span>
            </div>
          )}
        </Field>
      </Group>
    </div>
  )
}

function Editor({ settings, update }: SectionProps) {
  return (
    <div className="flex flex-col gap-5">
      <Group title="Data font">
        <FontPicker
          font={settings.font}
          onChange={(part) => update({ font: { ...settings.font, ...part } })}
        />
      </Group>

      <Group title="SQL editor">
        <Checkbox
          label="Use word wrap"
          checked={settings.wordWrap}
          onChange={(event) => update({ wordWrap: event.target.checked })}
        />
      </Group>
    </div>
  )
}

function Records({ settings, update }: SectionProps) {
  return (
    <Group title="What a new tab starts with">
      <Field label="Records per page" inline hint="A table read and a query result alike.">
        {(controlId) => (
          <div className="w-32">
            <SelectInput
              id={controlId}
              value={String(settings.pageSize)}
              onChange={(event) => update({ pageSize: Number(event.target.value) })}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </SelectInput>
          </div>
        )}
      </Field>

      <Field label="Query row limit" inline hint="What a query tab caps its read at.">
        {(controlId) => (
          <div className="w-32">
            <SelectInput
              id={controlId}
              value={String(settings.queryRows)}
              onChange={(event) => update({ queryRows: Number(event.target.value) })}
            >
              {QUERY_ROW_LIMITS.map((rows) => (
                <option key={rows} value={rows}>
                  {rows}
                </option>
              ))}
            </SelectInput>
          </div>
        )}
      </Field>
    </Group>
  )
}
