import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import axios from 'axios';
import Jimp from 'jimp';
import { ImageVerdict } from '../types/models';
import { logger } from './loggerService';

export class ImageHasher {
  private static cacheDir = path.join(os.homedir(), '.walmart_emry_qc', 'cache', 'images');

  private static initCacheDir(): void {
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  private static getCacheFilePath(url: string): string {
    this.initCacheDir();
    const hash = crypto.createHash('md5').update(url).digest('hex');
    return path.join(this.cacheDir, `${hash}.jpg`);
  }

  public static async downloadImage(url: string, timeoutMs: number = 15000): Promise<Jimp | null> {
    if (!url || !url.startsWith('http')) return null;

    const cachePath = this.getCacheFilePath(url);
    if (fs.existsSync(cachePath)) {
      try {
        const buffer = fs.readFileSync(cachePath);
        return await Jimp.read(buffer);
      } catch (e) {
        // Corrupted cache file, proceed to re-download
      }
    }

    try {
      const resp = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: timeoutMs,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
      });

      if (resp.status === 200 && resp.data) {
        const buffer = Buffer.from(resp.data);
        const image = await Jimp.read(buffer);
        try {
          fs.writeFileSync(cachePath, buffer);
        } catch (e) {}
        return image;
      }
      return null;
    } catch (err: any) {
      logger.debug('IMAGE', `Failed to download image ${url}: ${err.message}`);
      return null;
    }
  }

  /**
   * Difference Hash (dHash)
   * 1. Resize to 9x8 grayscale
   * 2. Compare adjacent pixels per row
   * 3. Produces 64-bit binary string
   */
  public static computeDHash(image: Jimp): string {
    const clone = image.clone().resize(9, 8).grayscale();
    let hashBits = '';

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const leftPixel = Jimp.intToRGBA(clone.getPixelColor(x, y)).r;
        const rightPixel = Jimp.intToRGBA(clone.getPixelColor(x + 1, y)).r;
        hashBits += leftPixel > rightPixel ? '1' : '0';
      }
    }

    return hashBits;
  }

  /**
   * Average / Perceptual Hash (aHash / pHash approximation)
   * 1. Resize to 8x8 grayscale
   * 2. Calculate mean pixel brightness
   * 3. Compare each pixel with mean -> 64-bit binary string
   */
  public static computeAHash(image: Jimp): string {
    const clone = image.clone().resize(8, 8).grayscale();
    let sum = 0;
    const values: number[] = [];

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const val = Jimp.intToRGBA(clone.getPixelColor(x, y)).r;
        values.push(val);
        sum += val;
      }
    }

    const mean = sum / 64;
    return values.map((v) => (v >= mean ? '1' : '0')).join('');
  }

  public static hammingDistance(hash1: string, hash2: string): number {
    let diff = 0;
    const len = Math.min(hash1.length, hash2.length);
    for (let i = 0; i < len; i++) {
      if (hash1[i] !== hash2[i]) {
        diff++;
      }
    }
    return diff + Math.abs(hash1.length - hash2.length);
  }

  public static computeSimilarity(img1: Jimp | null, img2: Jimp | null): number {
    if (!img1 || !img2) return 0.0;

    try {
      const dhash1 = this.computeDHash(img1);
      const dhash2 = this.computeDHash(img2);
      const dhashDist = this.hammingDistance(dhash1, dhash2);

      const ahash1 = this.computeAHash(img1);
      const ahash2 = this.computeAHash(img2);
      const ahashDist = this.hammingDistance(ahash1, ahash2);

      // Weighted average (60% dHash, 40% aHash)
      const avgDist = dhashDist * 0.6 + ahashDist * 0.4;
      const sim = Math.max(0.0, Math.min(100.0, 100.0 * (1.0 - avgDist / 64.0)));
      return Math.round(sim * 10) / 10;
    } catch (err: any) {
      logger.error('IMAGE', `Hash calculation failed: ${err.message}`);
      return 0.0;
    }
  }

  public static async compareImageUrls(
    url1: string,
    url2: string,
    passThreshold: number = 70.0,
    reviewThreshold: number = 50.0
  ): Promise<{ score: number; verdict: ImageVerdict }> {
    if (!url1 || !url2) {
      return { score: 0.0, verdict: 'N/A' };
    }

    const [img1, img2] = await Promise.all([this.downloadImage(url1), this.downloadImage(url2)]);

    if (!img1 || !img2) {
      return { score: 0.0, verdict: 'N/A' };
    }

    const score = this.computeSimilarity(img1, img2);

    let verdict: ImageVerdict = 'N/A';
    if (score >= passThreshold) {
      verdict = 'PASS';
    } else if (score >= reviewThreshold) {
      verdict = 'UNCERTAIN';
    } else {
      verdict = 'FAIL';
    }

    return { score, verdict };
  }
}
