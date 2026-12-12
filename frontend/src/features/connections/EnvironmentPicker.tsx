import { useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'

import { ENVIRONMENTS, MAX_TAG_LENGTH, environmentInfo, normalizeTag } from '@/bridge/connections'
import { Button } from '@/shared/ui/Button'
import { SelectInput, TextInput } from '@/shared/ui/Field'
import { useConnectionsStore } from '@/stores/connections'
import { useObjectStoresStore } from '@/stores/objectStores'

import { EnvironmentDot } from './EnvironmentDot'

/** The option that turns the list into a box to type a tag into. Never a value that is saved. */
const NEW_TAG = '\u0000new'

/**
 * The environment a connection is tagged with: the three built-ins, every tag the reader has
 * already named on a database connection or a bucket, and `New tag…` to name another.
 *
 * A tag is kept nowhere but on the profiles wearing it — there is no list of tags to manage —
 * so one that no profile carries any more simply stops being offered. Typing a built-in's name
 * picks the built-in (`normalizeTag`), because a tag reading "production" that guards nothing is
 * the one mistake this field exists to prevent.
 */
export function EnvironmentPicker({
  id,
  invalid = false,
  value,
  onChange,
}: {
  id: string
  invalid?: boolean
  value: string
  onChange: (value: string) => void
}) {
  const connectionProfiles = useConnectionsStore((s) => s.profiles)
  const storeProfiles = useObjectStoresStore((s) => s.profiles)
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')

  const tags = useMemo(() => {
    const named = new Set<string>()
    for (const one of [...connectionProfiles, ...storeProfiles]) {
      if (one.environment && environmentInfo(one.environment).custom) named.add(one.environment)
    }
    if (value && environmentInfo(value).custom) named.add(value)
    return [...named].sort((a, b) => a.localeCompare(b))
  }, [connectionProfiles, storeProfiles, value])

  const commit = () => {
    const tag = normalizeTag(draft)
    if (tag !== '') onChange(tag)
    setTyping(false)
    setDraft('')
  }

  const cancel = () => {
    setTyping(false)
    setDraft('')
  }

  if (typing) {
    return (
      <div className="flex items-center gap-2">
        <EnvironmentDot environment={normalizeTag(draft)} />
        <TextInput
          id={id}
          autoFocus
          invalid={invalid}
          value={draft}
          maxLength={MAX_TAG_LENGTH}
          placeholder="e.g. uat, qa-eu"
          className="flex-1"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              cancel()
            }
          }}
        />
        <Button
          variant="primary"
          icon={<Check size={14} />}
          disabled={draft.trim() === ''}
          onClick={commit}
        >
          Add
        </Button>
        <Button variant="subtle" icon={<X size={14} />} aria-label="Cancel" onClick={cancel} />
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <EnvironmentDot environment={value} />
      <SelectInput
        id={id}
        invalid={invalid}
        value={value}
        onChange={(e) => {
          if (e.target.value === NEW_TAG) setTyping(true)
          else onChange(e.target.value)
        }}
      >
        {ENVIRONMENTS.map((one) => (
          <option key={one.value} value={one.value}>
            {one.label}
          </option>
        ))}
        {tags.length > 0 ? (
          <optgroup label="Your tags">
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </optgroup>
        ) : null}
        <option value={NEW_TAG}>New tag…</option>
      </SelectInput>
    </div>
  )
}
