import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { LiveEventPayload } from '../types/models';

export class LoggerService {
  private static instance: LoggerService;
  private logDir: string;
  private currentLogFile: string;
  private logs: LiveEventPayload[] = [];
  private maxMemoryLogs = 10000;

  private constructor() {
    const home = os.homedir();
    this.logDir = path.join(home, '.walmart_emry_qc', 'logs');
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
    const today = new Date().toISOString().split('T')[0];
    this.currentLogFile = path.join(this.logDir, `app_${today}.log`);
  }

  public static getInstance(): LoggerService {
    if (!LoggerService.instance) {
      LoggerService.instance = new LoggerService();
    }
    return LoggerService.instance;
  }

  public log(level: LiveEventPayload['level'], tag: string, message: string): void {
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0]; // HH:MM:SS
    const event: LiveEventPayload = {
      level,
      tag,
      message,
      timestamp,
    };

    this.logs.push(event);
    if (this.logs.length > this.maxMemoryLogs) {
      this.logs.shift();
    }

    // Write to disk file
    const logLine = `[${now.toISOString()}] [${level}] [${tag}] ${message}\n`;
    try {
      fs.appendFileSync(this.currentLogFile, logLine, 'utf8');
    } catch (err) {
      console.error('Failed to write log to disk:', err);
    }

    // Broadcast to renderer windows if in Electron runtime
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const electron = require('electron');
      if (electron && electron.BrowserWindow && typeof electron.BrowserWindow.getAllWindows === 'function') {
        electron.BrowserWindow.getAllWindows().forEach((win: any) => {
          if (!win.isDestroyed()) {
            win.webContents.send('log-event', event);
          }
        });
      }
    } catch (e) {
      // Running outside electron main process (e.g. unit tests or workers)
    }
  }

  public info(tag: string, message: string): void {
    this.log('INFO', tag, message);
  }

  public warn(tag: string, message: string): void {
    this.log('WARNING', tag, message);
  }

  public error(tag: string, message: string): void {
    this.log('ERROR', tag, message);
  }

  public success(tag: string, message: string): void {
    this.log('SUCCESS', tag, message);
  }

  public debug(tag: string, message: string): void {
    this.log('DEBUG', tag, message);
  }

  public getLogs(): LiveEventPayload[] {
    return [...this.logs];
  }

  public clearScreen(): void {
    this.logs = [];
  }

  public purgeDiskLogs(): { count: number; error?: string } {
    try {
      let count = 0;
      if (fs.existsSync(this.logDir)) {
        const files = fs.readdirSync(this.logDir);
        for (const file of files) {
          if (file.endsWith('.log') || file.includes('.log.')) {
            fs.unlinkSync(path.join(this.logDir, file));
            count++;
          }
        }
      }
      this.clearScreen();
      return { count };
    } catch (err: any) {
      return { count: 0, error: err.message };
    }
  }

  public exportLogs(targetPath: string): boolean {
    try {
      const content = this.logs
        .map((l) => `[${l.timestamp}] [${l.level}] [${l.tag}] ${l.message}`)
        .join('\n');
      fs.writeFileSync(targetPath, content, 'utf8');
      return true;
    } catch (err) {
      this.error('LOGGER', `Failed to export logs to ${targetPath}: ${err}`);
      return false;
    }
  }
}

export const logger = LoggerService.getInstance();
