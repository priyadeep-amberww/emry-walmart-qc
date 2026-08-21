import axios, { AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { WalmartCredentials } from '../types/config';
import { WalmartItemData } from '../types/models';
import { logger } from './loggerService';

const WALMART_TOKEN_URL = 'https://marketplace.walmartapis.com/v3/token';
const WALMART_ITEMS_URL = 'https://marketplace.walmartapis.com/v3/items';
const WALMART_SVC_NAME = 'Walmart Marketplace';
const TOKEN_BUFFER_MS = 60 * 1000; // 1 minute buffer

export class WalmartClient {
  private creds: WalmartCredentials;
  private accessToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private http: AxiosInstance;

  constructor(credentials?: WalmartCredentials) {
    this.creds = credentials || {
      client_id: '',
      client_secret: '',
      channel_type: '',
      environment: 'production',
    };
    this.http = axios.create({
      timeout: 25000,
    });
  }

  public updateCredentials(credentials: WalmartCredentials): void {
    this.creds = credentials;
    this.accessToken = null;
    this.tokenExpiresAt = 0;
  }

  private getBasicAuthHeader(): string {
    const raw = `${this.creds.client_id.trim()}:${this.creds.client_secret.trim()}`;
    const encoded = Buffer.from(raw, 'utf-8').toString('base64');
    return `Basic ${encoded}`;
  }

  public async ensureToken(forceRefresh: boolean = false): Promise<string> {
    const now = Date.now();
    if (!forceRefresh && this.accessToken && now < this.tokenExpiresAt - TOKEN_BUFFER_MS) {
      return this.accessToken;
    }

    if (!this.creds.client_id || !this.creds.client_secret) {
      throw new Error('Walmart Client ID and Client Secret must be configured.');
    }

    logger.debug('WMT', 'Requesting Walmart OAuth 2.0 access token...');
    try {
      const response = await this.http.post(
        WALMART_TOKEN_URL,
        'grant_type=client_credentials',
        {
          headers: {
            Authorization: this.getBasicAuthHeader(),
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'WM_SVC.NAME': WALMART_SVC_NAME,
            'WM_QOS.CORRELATION_ID': uuidv4(),
          },
        }
      );

      const data = response.data;
      if (!data || !data.access_token) {
        throw new Error(`Invalid token response: ${JSON.stringify(data)}`);
      }

      this.accessToken = String(data.access_token);
      const expiresInSec = data.expires_in || 900;
      this.tokenExpiresAt = now + expiresInSec * 1000;
      logger.info('WMT', `Walmart OAuth token acquired (expires in ${expiresInSec}s).`);
      return this.accessToken;
    } catch (err: any) {
      const msg = err.response?.data ? JSON.stringify(err.response.data) : err.message;
      logger.error('WMT', `Walmart OAuth Authentication failed: ${msg}`);
      throw new Error(`Walmart Auth Failed: ${msg}`);
    }
  }

  private async getHeaders(): Promise<Record<string, string>> {
    const token = await this.ensureToken();
    const headers: Record<string, string> = {
      'WM_SEC.ACCESS_TOKEN': token,
      'WM_SVC.NAME': WALMART_SVC_NAME,
      'WM_QOS.CORRELATION_ID': uuidv4(),
      Accept: 'application/json',
    };
    if (this.creds.channel_type) {
      headers['WM_CONSUMER.CHANNEL.TYPE'] = this.creds.channel_type.trim();
    }
    return headers;
  }

  public async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      await this.ensureToken(true);
      return { success: true, message: 'Successfully authenticated with Walmart Marketplace API.' };
    } catch (err: any) {
      return { success: false, message: err.message };
    }
  }

  private async executeGet(url: string, params?: Record<string, any>): Promise<any> {
    const maxRetries = 3;
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const headers = await this.getHeaders();
        const response = await this.http.get(url, { headers, params });
        if (response.status === 200) {
          return response.data;
        }
      } catch (err: any) {
        const status = err.response?.status;

        if (status === 404) {
          return null; // Not found
        }

        if (status === 401 && attempt === 0) {
          logger.warn('WMT', 'Walmart token expired or rejected. Refreshing and retrying...');
          await this.ensureToken(true);
          continue;
        }

        if (status === 429) {
          const waitMs = Math.pow(2, attempt) * 10000 + Math.random() * 3000;
          logger.warn('WMT', `Walmart rate limit (429). Retrying in ${(waitMs / 1000).toFixed(1)}s (attempt ${attempt + 1}/${maxRetries})...`);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        if (attempt < maxRetries - 1) {
          const waitMs = (attempt + 1) * 3000;
          logger.warn('WMT', `Walmart API glitch (${err.message}). Retrying in ${(waitMs / 1000).toFixed(1)}s...`);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        throw err;
      }
    }
    return null;
  }

  public parseApiResponse(data: any): WalmartItemData {
    if (!data || typeof data !== 'object') {
      return {
        item_id: '',
        sku: '',
        product_name: '',
        brand: '',
        model_number: '',
        manufacturer_part_number: '',
        upc: '',
        gtin: '',
        multipack_quantity: 1,
        count_per_pack: 1,
        price: 0.0,
        currency: 'USD',
        main_image_url: '',
        additional_images: [],
        short_description: '',
        long_description: '',
        published_status: '',
        lifecycle_status: '',
        raw_json: data,
      };
    }

    let item = data;
    if (Array.isArray(data.ItemResponse) && data.ItemResponse.length > 0) {
      item = data.ItemResponse[0];
    } else if (Array.isArray(data.elements) && data.elements.length > 0) {
      item = data.elements[0];
    } else if (Array.isArray(data.items) && data.items.length > 0) {
      item = data.items[0];
    }

    const itemId = String(item.wpid || item.itemId || item.id || item.martId || '').trim();
    const sku = String(item.sku || '').trim();
    const productName = String(item.productName || item.title || item.name || '').trim();
    const brand = String(item.brand || '').trim();
    const modelNumber = String(item.modelNumber || item.model || item.manufacturerPartNumber || '').trim();
    const mpn = String(item.manufacturerPartNumber || item.mpn || modelNumber || '').trim();

    let upc = String(item.upc || '').trim();
    let gtin = String(item.gtin || '').trim();

    if (Array.isArray(item.productIdentifiers)) {
      for (const pid of item.productIdentifiers) {
        if (pid && typeof pid === 'object') {
          const pType = String(pid.productIdType || '').toUpperCase();
          const pVal = String(pid.productId || '').trim();
          if (pType === 'UPC' && !upc) upc = pVal;
          if (pType === 'GTIN' && !gtin) gtin = pVal;
        }
      }
    }

    let multipack = 1;
    if (item.multipackQuantity || item.multipack) {
      const num = parseInt(item.multipackQuantity || item.multipack, 10);
      if (!isNaN(num) && num > 0) multipack = num;
    }

    let countPerPack = 1;
    if (item.countPerPack || item.count) {
      const num = parseInt(item.countPerPack || item.count, 10);
      if (!isNaN(num) && num > 0) countPerPack = num;
    }

    let price = 0.0;
    let currency = 'USD';
    if (item.price && typeof item.price === 'object') {
      price = parseFloat(item.price.amount || 0.0);
      currency = String(item.price.currency || 'USD');
    } else if (typeof item.price === 'number') {
      price = item.price;
    } else if (typeof item.price === 'string') {
      price = parseFloat(item.price.replace('$', '').trim()) || 0.0;
    }

    let mainImageUrl = String(item.mainImageUrl || item.imageUrl || item.primaryImageUrl || '').trim();
    const additionalImages: string[] = [];
    const rawImages = item.assetImages || item.images || item.imageUrls || [];
    if (Array.isArray(rawImages)) {
      for (const img of rawImages) {
        let imgUrl = '';
        if (typeof img === 'string') imgUrl = img.trim();
        else if (img && typeof img === 'object') imgUrl = String(img.url || img.imageUrl || '').trim();

        if (imgUrl && imgUrl !== mainImageUrl && !additionalImages.includes(imgUrl)) {
          additionalImages.push(imgUrl);
        }
      }
    }

    if (!mainImageUrl && additionalImages.length > 0) {
      mainImageUrl = additionalImages[0];
    }

    return {
      item_id: itemId,
      sku,
      product_name: productName,
      brand,
      model_number: modelNumber,
      manufacturer_part_number: mpn,
      upc,
      gtin,
      multipack_quantity: multipack,
      count_per_pack: countPerPack,
      price: isNaN(price) ? 0.0 : price,
      currency,
      main_image_url: mainImageUrl,
      additional_images: additionalImages,
      short_description: String(item.shortDescription || '').trim(),
      long_description: String(item.longDescription || item.description || '').trim(),
      published_status: String(item.publishedStatus || '').trim(),
      lifecycle_status: String(item.lifecycleStatus || '').trim(),
      raw_json: data,
    };
  }

  public async fetchItemById(itemId: string): Promise<WalmartItemData | null> {
    const cleanId = String(itemId).trim();
    if (!cleanId) return null;
    const data = await this.executeGet(`${WALMART_ITEMS_URL}/${cleanId}`);
    return data ? this.parseApiResponse(data) : null;
  }

  public async fetchItemBySku(sku: string): Promise<WalmartItemData | null> {
    const cleanSku = String(sku).trim();
    if (!cleanSku) return null;
    const data = await this.executeGet(WALMART_ITEMS_URL, { sku: cleanSku });
    return data ? this.parseApiResponse(data) : null;
  }

  public async fetchItemByGtin(gtin: string, productIdType: string = 'GTIN'): Promise<WalmartItemData | null> {
    const cleanGtin = String(gtin).trim();
    if (!cleanGtin) return null;

    let data = await this.executeGet(`${WALMART_ITEMS_URL}/${cleanGtin}`, { productIdType });
    if (!data) {
      const paramKey = productIdType.toUpperCase() === 'UPC' ? 'upc' : 'gtin';
      data = await this.executeGet(WALMART_ITEMS_URL, { [paramKey]: cleanGtin });
    }
    return data ? this.parseApiResponse(data) : null;
  }

  public async fetchItemMulti(params: {
    itemId?: string;
    sku?: string;
    gtin?: string;
    upc?: string;
  }): Promise<WalmartItemData | null> {
    const { itemId, sku, gtin, upc } = params;

    // 1. Try Item ID
    if (itemId && itemId.trim()) {
      const res = await this.fetchItemById(itemId.trim());
      if (res) return res;
    }

    // 2. Try GTIN
    if (gtin && gtin.trim()) {
      const res = await this.fetchItemByGtin(gtin.trim(), 'GTIN');
      if (res) return res;
    }

    // 3. Try UPC
    if (upc && upc.trim()) {
      const res = await this.fetchItemByGtin(upc.trim(), 'UPC');
      if (res) return res;
    }

    // 4. Try Seller SKU
    if (sku && sku.trim()) {
      const res = await this.fetchItemBySku(sku.trim());
      if (res) return res;
    }

    return null;
  }

  public async fetchItemFlexible(identifier: string): Promise<WalmartItemData | null> {
    const ident = String(identifier).trim();
    if (!ident) return null;

    // If digits only
    if (/^\d+$/.test(ident)) {
      if (ident.length === 12 || ident.length === 13 || ident.length === 14) {
        const byGtin = await this.fetchItemByGtin(ident, 'GTIN');
        if (byGtin) return byGtin;
        const byUpc = await this.fetchItemByGtin(ident, 'UPC');
        if (byUpc) return byUpc;
      }
      const byId = await this.fetchItemById(ident);
      if (byId) return byId;
      return await this.fetchItemBySku(ident);
    }

    // Alphanumeric with letters/symbols
    const bySku = await this.fetchItemBySku(ident);
    if (bySku) return bySku;
    return await this.fetchItemById(ident);
  }
}
