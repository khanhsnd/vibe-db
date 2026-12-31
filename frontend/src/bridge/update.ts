import * as api from '@wailsjs/go/app/UpdateAPI'
import type { app } from '@wailsjs/go/models'

import { call } from './errors'

export type UpdateInfo = app.UpdateInfo

/** The installed app decides availability and, on Windows, verifies a download before using it. */
export const updates = {
  check: (): Promise<UpdateInfo> => call(() => api.Check()),
  /** Windows only. The download is kept until `install`, and asking again for one already kept is free. */
  download: (): Promise<void> => call(() => api.DownloadUpdate()),
  /** Closes the app: the new version takes its place and is opened. */
  install: (): Promise<void> => call(() => api.InstallUpdate()),
  openRelease: (): Promise<void> => call(() => api.OpenRelease()),
}
