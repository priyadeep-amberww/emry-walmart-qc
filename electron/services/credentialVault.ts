import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { AppConfig, ClaudeCredentials, EJDCredentials, WalmartCredentials, DEFAULT_CONFIG } from '../types/config';
import { logger } from './loggerService';

export class CredentialVault {
  private static vaultPath: string = path.join(os.homedir(), '.walmart_emry_qc', 'credentials.enc');
  private static configPath: string = path.join(os.homedir(), '.walmart_emry_qc', 'config.json');
  private static SALT = Buffer.from('walmart_ejd_qc_secure_vault_salt_2026_v1', 'utf-8');

  private static getMachineKey(): Buffer {
    const hostname = os.hostname() || 'unknown_host';
    const username = os.userInfo().username || os.platform();
    const platform = os.platform();
    const machineSeed = `${hostname}:${username}:${platform}:${this.SALT.toString('utf-8')}`;
    return crypto.pbkdf2Sync(machineSeed, this.SALT, 100000, 32, 'sha256');
  }

  public static saveCredentials(
    ejd?: Partial<EJDCredentials>,
    walmart?: Partial<WalmartCredentials>,
    claude?: Partial<ClaudeCredentials>
  ): boolean {
    try {
      const existing = this.loadCredentials();
      const payload = {
        ejd: { ...existing.ejd, ...ejd },
        walmart: { ...existing.walmart, ...walmart },
        claude: { ...existing.claude, ...claude },
      };

      const key = this.getMachineKey();
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

      const jsonStr = JSON.stringify(payload);
      let encrypted = cipher.update(jsonStr, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      const authTag = cipher.getAuthTag();

      const diskData = JSON.stringify({
        iv: iv.toString('hex'),
        authTag: authTag.toString('hex'),
        data: encrypted,
      });

      const dir = path.dirname(this.vaultPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.vaultPath, diskData, 'utf8');
      logger.info('VAULT', 'Credentials securely encrypted and saved to vault.');
      return true;
    } catch (err: any) {
      logger.error('VAULT', `Failed to encrypt credentials: ${err.message}`);
      return false;
    }
  }

  public static loadCredentials(): {
    ejd: EJDCredentials;
    walmart: WalmartCredentials;
    claude: ClaudeCredentials;
  } {
    if (!fs.existsSync(this.vaultPath)) {
      return {
        ejd: { ...DEFAULT_CONFIG.ejd },
        walmart: { ...DEFAULT_CONFIG.walmart },
        claude: { ...DEFAULT_CONFIG.claude },
      };
    }

    try {
      const fileContent = fs.readFileSync(this.vaultPath, 'utf8');
      const { iv, authTag, data } = JSON.parse(fileContent);

      const key = this.getMachineKey();
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
      decipher.setAuthTag(Buffer.from(authTag, 'hex'));

      let decrypted = decipher.update(data, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      const payload = JSON.parse(decrypted);
      return {
        ejd: { ...DEFAULT_CONFIG.ejd, ...payload.ejd },
        walmart: { ...DEFAULT_CONFIG.walmart, ...payload.walmart },
        claude: { ...DEFAULT_CONFIG.claude, ...payload.claude },
      };
    } catch (err: any) {
      logger.warn('VAULT', `Could not decrypt vault (machine key mismatch or corrupt): ${err.message}`);
      return {
        ejd: { ...DEFAULT_CONFIG.ejd },
        walmart: { ...DEFAULT_CONFIG.walmart },
        claude: { ...DEFAULT_CONFIG.claude },
      };
    }
  }

  public static clearCredentials(): boolean {
    try {
      if (fs.existsSync(this.vaultPath)) {
        fs.unlinkSync(this.vaultPath);
      }
      logger.info('VAULT', 'Encrypted credential vault deleted.');
      return true;
    } catch (err: any) {
      logger.error('VAULT', `Failed to delete credential vault: ${err.message}`);
      return false;
    }
  }

  public static loadFullConfig(): AppConfig {
    let config: AppConfig = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    if (fs.existsSync(this.configPath)) {
      try {
        const raw = fs.readFileSync(this.configPath, 'utf8');
        const parsed = JSON.parse(raw);
        config = { ...config, ...parsed };
      } catch (err) {
        logger.warn('CONFIG', `Failed to read config file, using defaults.`);
      }
    }
    const creds = this.loadCredentials();
    config.ejd = creds.ejd;
    config.walmart = creds.walmart;
    config.claude = creds.claude;
    return config;
  }

  public static saveFullConfig(config: AppConfig): boolean {
    try {
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      // Save non-sensitive settings to config.json
      const settingsPayload = {
        thresholds: config.thresholds,
        browser: config.browser,
        theme: config.theme,
        auto_export_path: config.auto_export_path,
      };
      fs.writeFileSync(this.configPath, JSON.stringify(settingsPayload, null, 2), 'utf8');

      // Save credentials to encrypted vault
      this.saveCredentials(config.ejd, config.walmart, config.claude);
      logger.info('CONFIG', 'Application configuration saved successfully.');
      return true;
    } catch (err: any) {
      logger.error('CONFIG', `Failed to save full config: ${err.message}`);
      return false;
    }
  }
}
