import * as api from '@wailsjs/go/app/SystemAPI'

/**
 * Whether a translucent window is the **whole window** drawn at an opacity rather than a blurred
 * backdrop behind see-through surfaces — Windows before 11 22H2, which has no backdrop to show. A
 * run outside the desktop shell answers false.
 */
export async function windowFadesWhole(): Promise<boolean> {
  try {
    return await api.WindowFadesWhole()
  } catch {
    return false
  }
}

/**
 * Draws the whole window at `percent`, where it fades whole. A failure is not one the reader can act
 * on — the window simply stays as it was — so it is swallowed.
 */
export async function setWindowOpacity(percent: number): Promise<void> {
  try {
    await api.SetWindowOpacity(Math.round(percent))
  } catch {
    // The window stays as it is.
  }
}
