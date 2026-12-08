import { app, BrowserWindow, dialog, shell } from 'electron'
import { join } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { AuthService } from './auth/auth.service'
import { initializeDatabase } from './database/initialize'
import { createPrismaClient } from './database/prisma'
import { registerHandlers } from './ipc/register-handlers'
import type { PrismaClient } from './generated/prisma/client'
import { BackupService } from './services/backup.service'

let prisma: PrismaClient | null = null
let databasePath: string | null = null
let backupTimer: NodeJS.Timeout | null = null

function createWindow(auth: AuthService): void {
  if (!prisma || !databasePath) throw new Error('Database is not initialized.')
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1000,
    minHeight: 720,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fa',
    title: 'Restaurant Desktop',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true
    }
  })

  registerHandlers(mainWindow, auth, prisma, databasePath)
  if (!backupTimer)
    backupTimer = new BackupService(prisma, auth, databasePath).startAutomaticBackups()
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed =
      is.dev &&
      process.env.ELECTRON_RENDERER_URL &&
      url.startsWith(process.env.ELECTRON_RENDERER_URL)
    if (!allowed && !url.startsWith('file://')) event.preventDefault()
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.restaurantdesktop.app')
  app.on('browser-window-created', (_event, window) => optimizer.watchWindowShortcuts(window))

  try {
    const localDatabasePath = join(app.getPath('userData'), 'restaurant.sqlite')
    databasePath = localDatabasePath
    initializeDatabase(localDatabasePath)
    prisma = createPrismaClient(localDatabasePath)
    await prisma.$connect()
    createWindow(new AuthService(prisma))
  } catch (error) {
    console.error('Application initialization failed', error)
    await dialog.showMessageBox({
      type: 'error',
      title: 'Could not open restaurant data',
      message: 'Restaurant Desktop could not initialize its local database.',
      detail:
        'Your data was not changed. Close the app and try again. If this keeps happening, contact your administrator.'
    })
    app.quit()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && prisma) createWindow(new AuthService(prisma))
  })
})

app.on('before-quit', () => {
  if (backupTimer) clearInterval(backupTimer)
  if (prisma) void prisma.$disconnect()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
