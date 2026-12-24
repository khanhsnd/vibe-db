import { AlertTriangle, SearchX, ShieldAlert, type LucideIcon } from 'lucide-react'

import { environmentInfo } from '@/bridge/connections'
import { needsConfirming, type ScriptReview } from '@/bridge/query'
import { cn } from '@/lib/cn'

import type { NameWarning } from './names'

/**
 * The strip under the editor. It says three things: what is **wrong** with the script, which name the
 * catalogue has not got, and what running it would **do** that the connection's environment says has
 * to be answered for.
 *
 * **It is always drawn and always one line high.** What it says comes and goes while a statement is
 * being typed, and a strip that came and went with it moved the text under the reader's caret on
 * every fault. So the three share the line, and an editor with nothing to report keeps an empty one —
 * empty rather than "no problems", because a check that was not made says nothing either.
 */
export function ScriptProblems({
  review,
  names,
  onReveal,
}: {
  review: ScriptReview
  names: readonly NameWarning[]
  /** Puts the caret on a statement or a fault, which is what makes the strip worth clicking. */
  onReveal: (offset: number) => void
}) {
  const [problem] = review.problems
  const [unknown] = names
  const guarded = needsConfirming(review)
  const [first] = guarded

  const environment = environmentInfo(review.environment)

  return (
    <div className="flex h-6 shrink-0 items-stretch overflow-hidden border-t border-line bg-bar">
      {problem ? (
        <Finding
          icon={AlertTriangle}
          tone="text-danger"
          text={problem.message}
          more={review.problems.length - 1}
          onClick={() => onReveal(problem.start)}
        />
      ) : null}

      {unknown ? (
        <Finding
          icon={SearchX}
          tone="text-warn"
          text={unknown.message}
          more={names.length - 1}
          onClick={() => onReveal(unknown.start)}
        />
      ) : null}

      {first ? (
        <Finding
          icon={ShieldAlert}
          tone="text-warn"
          text={`${summarise(guarded.length)}${
            environment.value === '' ? '' : ` on ${environment.label}`
          }. Execute will ask first.`}
          onClick={() => onReveal(first.start)}
        />
      ) : null}
    </div>
  )
}

/** One thing the strip says. It gives up its own width before the line gives up its height. */
function Finding({
  icon: Icon,
  tone,
  text,
  more = 0,
  onClick,
}: {
  icon: LucideIcon
  tone: string
  text: string
  /** How many others of the same kind stand behind this one. */
  more?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      title={text}
      onClick={onClick}
      className={cn('flex min-w-0 items-center gap-1.5 px-2 text-left text-xs hover:bg-hover', tone)}
    >
      <Icon size={12} className="shrink-0" />
      <span className="truncate">{text}</span>
      {more > 0 ? <span className="shrink-0 text-faint">+{more} more</span> : null}
    </button>
  )
}

function summarise(count: number): string {
  return count === 1 ? '1 statement here changes data' : `${count} statements here change data`
}
