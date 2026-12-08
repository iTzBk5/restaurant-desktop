import { BrowserWindow } from 'electron'
import type { OrderRecord } from '../../shared/api'
import { formatReceiptHtml } from './receipt-template'

export class ReceiptPrinterService {
  async print(parent: BrowserWindow, order: OrderRecord): Promise<void> {
    const window = new BrowserWindow({
      width: 420,
      height: 720,
      show: false,
      parent,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
    try {
      await window.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(formatReceiptHtml(order))}`
      )
      await new Promise<void>((resolve, reject) => {
        window.webContents.print({ silent: false, printBackground: true }, (success, reason) => {
          if (success) resolve()
          else reject(new Error(reason || 'The receipt could not be printed.'))
        })
      })
    } finally {
      if (!window.isDestroyed()) window.close()
    }
  }
}
