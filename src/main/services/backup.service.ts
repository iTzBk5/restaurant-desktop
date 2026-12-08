import Database from 'better-sqlite3'
import { app, dialog, type BrowserWindow } from 'electron'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '../generated/prisma/client'
import { AuthService } from '../auth/auth.service'
import { AppError } from '../errors/app-error'
import { initializeDatabase } from '../database/initialize'
import { businessDateString } from '../utils/business-date'

export interface BackupStatus {
  latestPath: string | null
  latestCreatedAt: string | null
  latestSizeBytes: number | null
  automaticBackupDate: string | null
}

export interface BackupResult {
  cancelled: boolean
  path?: string
  sizeBytes?: number
}

export class BackupService {
  private busy = false

  constructor(
    private readonly prisma: PrismaClient,
    private readonly auth: AuthService,
    private readonly databasePath: string,
    private readonly backupDirectory = join(app.getPath('userData'), 'backups')
  ) {}

  async status(): Promise<BackupStatus> {
    this.auth.requireAdmin()
    mkdirSync(this.backupDirectory, { recursive: true })
    const files = readdirSync(this.backupDirectory)
      .filter((file) => file.toLowerCase().endsWith('.sqlite'))
      .map((file) => {
        const path = join(this.backupDirectory, file)
        return { path, stat: statSync(path) }
      })
      .sort((left, right) => right.stat.mtimeMs - left.stat.mtimeMs)
    const latest = files[0]
    const automatic = files.find((file) => basename(file.path).startsWith('restaurant-daily-'))
    return {
      latestPath: latest?.path ?? null,
      latestCreatedAt: latest?.stat.mtime.toISOString() ?? null,
      latestSizeBytes: latest?.stat.size ?? null,
      automaticBackupDate: automatic
        ? (basename(automatic.path).match(/restaurant-daily-(\d{4}-\d{2}-\d{2})/)?.[1] ?? null)
        : null
    }
  }

  startAutomaticBackups(): NodeJS.Timeout {
    void this.createDailyBackup().catch((error: unknown) =>
      console.warn('Automatic backup could not be created.', error)
    )
    const timer = setInterval(
      () => {
        void this.createDailyBackup().catch((error: unknown) =>
          console.warn('Automatic backup could not be created.', error)
        )
      },
      6 * 60 * 60 * 1000
    )
    timer.unref()
    return timer
  }

  async createManual(parent: BrowserWindow): Promise<BackupResult> {
    this.auth.requireAdmin()
    const selection = await dialog.showOpenDialog(parent, {
      title: 'Choose a folder for the restaurant backup',
      properties: ['openDirectory', 'createDirectory']
    })
    if (selection.canceled || !selection.filePaths[0]) return { cancelled: true }
    const created = await this.createBackupAt(
      selection.filePaths[0],
      `restaurant-manual-${timestamp()}.sqlite`
    )
    return { cancelled: false, path: created, sizeBytes: statSync(created).size }
  }

  async restore(parent: BrowserWindow): Promise<BackupResult> {
    this.auth.requireAdmin()
    const selection = await dialog.showOpenDialog(parent, {
      title: 'Choose a Restaurant Desktop backup to restore',
      properties: ['openFile'],
      filters: [{ name: 'SQLite backup', extensions: ['sqlite', 'db'] }]
    })
    if (selection.canceled || !selection.filePaths[0]) return { cancelled: true }
    const selectedPath = resolve(selection.filePaths[0])
    if (selectedPath === resolve(this.databasePath)) {
      throw new AppError('INVALID_RESTORE_SOURCE', 'Choose a backup file, not the live database.')
    }
    if (this.busy) throw new AppError('BACKUP_BUSY', 'A backup or restore is already in progress.')
    this.busy = true
    const restorePath = `${this.databasePath}.${randomUUID()}.restore`
    const previousPath = `${this.databasePath}.${randomUUID()}.previous`
    let disconnected = false
    try {
      validateBackup(selectedPath)
      mkdirSync(this.backupDirectory, { recursive: true })
      const safetyPath = await this.createBackupAt(
        this.backupDirectory,
        `restaurant-pre-restore-${timestamp()}.sqlite`
      )
      await copyDatabaseSafely(selectedPath, restorePath)
      validateBackup(restorePath)

      await this.prisma.$disconnect()
      disconnected = true
      renameSync(this.databasePath, previousPath)
      removeSqliteSidecars(this.databasePath)
      renameSync(restorePath, this.databasePath)
      initializeDatabase(this.databasePath)
      validateBackup(this.databasePath)
      rmSync(previousPath, { force: true })
      return { cancelled: false, path: safetyPath, sizeBytes: statSync(safetyPath).size }
    } catch (error) {
      if (existsSync(previousPath)) {
        rmSync(this.databasePath, { force: true })
        removeSqliteSidecars(this.databasePath)
        renameSync(previousPath, this.databasePath)
        initializeDatabase(this.databasePath)
      }
      if (disconnected) await this.prisma.$connect()
      throw error
    } finally {
      rmSync(restorePath, { force: true })
      this.busy = false
    }
  }

  private async createDailyBackup(): Promise<void> {
    const date = businessDateString(new Date())
    const filename = `restaurant-daily-${date}.sqlite`
    mkdirSync(this.backupDirectory, { recursive: true })
    const destination = join(this.backupDirectory, filename)
    if (existsSync(destination)) {
      try {
        validateBackup(destination)
      } catch {
        rmSync(destination, { force: true })
      }
    }
    if (!existsSync(destination)) await this.createBackupAt(this.backupDirectory, filename)
    const dailyFiles = readdirSync(this.backupDirectory)
      .filter((file) => /^restaurant-daily-\d{4}-\d{2}-\d{2}\.sqlite$/.test(file))
      .sort()
      .reverse()
    for (const old of dailyFiles.slice(7)) rmSync(join(this.backupDirectory, old), { force: true })
  }

  private async createBackupAt(directory: string, filename: string): Promise<string> {
    if (this.busy && !filename.includes('pre-restore')) {
      throw new AppError('BACKUP_BUSY', 'A backup or restore is already in progress.')
    }
    const previousBusy = this.busy
    this.busy = true
    mkdirSync(directory, { recursive: true })
    const path = join(directory, filename)
    const database = new Database(this.databasePath)
    try {
      await database.backup(path)
    } catch (error) {
      rmSync(path, { force: true })
      throw error
    } finally {
      database.close()
      this.busy = previousBusy
    }
    validateBackup(path)
    return path
  }
}

async function copyDatabaseSafely(sourcePath: string, destinationPath: string): Promise<void> {
  const source = new Database(sourcePath, { readonly: true, fileMustExist: true })
  try {
    await source.backup(destinationPath)
  } finally {
    source.close()
  }
}

function validateBackup(path: string): void {
  const database = new Database(path, { readonly: true, fileMustExist: true })
  try {
    const integrity = database.pragma('integrity_check') as Array<{ integrity_check: string }>
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') {
      throw new AppError(
        'INVALID_BACKUP',
        'The selected database failed its SQLite integrity check.'
      )
    }
    const tables = new Set(
      (
        database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{
          name: string
        }>
      ).map((row) => row.name)
    )
    if (!tables.has('_AppMigration') || !tables.has('User') || !tables.has('Order')) {
      throw new AppError('INVALID_BACKUP', 'This file is not a Restaurant Desktop database backup.')
    }
  } finally {
    database.close()
  }
}

function removeSqliteSidecars(databasePath: string): void {
  rmSync(`${databasePath}-wal`, { force: true })
  rmSync(`${databasePath}-shm`, { force: true })
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}
