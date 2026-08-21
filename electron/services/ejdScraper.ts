import { Page } from 'playwright';
import { EJDHierarchy, EJDImageInfo, EJDSkuData, EJDVendorInfo } from '../types/models';
import { logger } from './loggerService';

const EJD_ITEM_DETAIL_URL = 'https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={sku}&IsFromSearch=1';
const SESSION_EXPIRED_TEXTS = [
  'session expired',
  'due to user inactivity',
  'logged off successfully',
  'apmsessiontimeout',
  'start a new session',
  'your session timed out',
];

export class EJDScraper {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  private isSessionExpired(html: string, url: string): boolean {
    if (url.includes('my.policy') || url.includes('my.logout')) return true;
    const lower = html.toLowerCase();
    for (const text of SESSION_EXPIRED_TEXTS) {
      if (lower.includes(text)) return true;
    }
    return false;
  }

  public parseViewModel(raw: any, sku: string): EJDSkuData {
    const item = raw?.ItemDetail || {};
    const vendor = raw?.VendorInfo || {};

    let retailPrice = 0.0;
    if (item.Retail !== undefined && item.Retail !== null) {
      retailPrice = parseFloat(String(item.Retail).replace('$', '').trim()) || 0.0;
    }

    const storeRetail = parseFloat(item.StoreRetailAmount || 0.0) || 0.0;
    const eachCost = parseFloat(item.EachCost || 0.0) || 0.0;
    const caseCost = parseFloat(item.OrderMultipleCost || 0.0) || 0.0;
    const eachWeight = parseFloat(item.EachWeight || 0.0) || 0.0;
    const orderMultiple = parseInt(item.OrderMultiple || 1, 10) || 1;
    const casePack = parseInt(item.CasePack || 1, 10) || 1;
    const rscQuantity = parseInt(item.RscQuantity || 0, 10) || 0;

    // Clean UPC list
    const primaryUpc = String(item.PrimaryUpc || '').trim();
    const rawUpcList = Array.isArray(item.UpcList) ? item.UpcList : [];
    const upcList: string[] = [];
    for (const u of rawUpcList) {
      const cleanU = String(u || '').trim();
      if (cleanU && !upcList.includes(cleanU)) {
        upcList.push(cleanU);
      }
    }
    if (primaryUpc && !upcList.includes(primaryUpc)) {
      upcList.unshift(primaryUpc);
    }

    // Images
    const rawImages = Array.isArray(item.ImageUrlList) ? item.ImageUrlList : [];
    const imageUrls: EJDImageInfo[] = [];
    const primaryImg = String(item.PrimaryImageURL || '').trim();

    for (const img of rawImages) {
      if (img && typeof img === 'object') {
        const high = String(img.HigherResolutionImageURL || '').trim();
        const med = String(img.MediumResolutionImageURL || '').trim();
        const thumb = String(img.ThumbnailImageURL || '').trim();
        const isPrimary = img.IsPrimary === true || String(img.PrimaryFlag || '').toUpperCase() === 'Y';
        const url = high || med || thumb;
        if (url) {
          imageUrls.push({
            url,
            is_primary: isPrimary,
            high_url: high,
            med_url: med,
            thumb_url: thumb,
          });
        }
      }
    }

    if (imageUrls.length === 0 && primaryImg) {
      imageUrls.push({ url: primaryImg, is_primary: true, high_url: primaryImg });
    }

    // Hierarchy
    const rawHier = item.Hierarchy || {};
    const hierarchy: EJDHierarchy = {
      department: String(rawHier.Department || '').trim(),
      category: String(rawHier.Cateogry || rawHier.Category || '').trim(),
      subcategory: String(rawHier.SubCategory || '').trim(),
      department_code: String(rawHier.DepartmentCode || '').trim(),
      category_code: String(rawHier.CateogryCode || rawHier.CategoryCode || '').trim(),
      subcategory_code: String(rawHier.SubCategoryCode || '').trim(),
    };

    // Features
    const rawFeat = Array.isArray(item.ProductFeatures) ? item.ProductFeatures : [];
    const features: string[] = [];
    for (const f of rawFeat) {
      if (typeof f === 'string' && f.trim()) {
        features.push(f.trim());
      } else if (f && typeof f === 'object') {
        const text = f.FeatureText || f.Text || '';
        if (text) features.push(String(text).trim());
      }
    }

    // Vendor Info
    const vendorInfo: EJDVendorInfo = {
      vendor_name: String(vendor.VendorName || item.VendorName || '').trim(),
      vendor_number: String(vendor.VendorNumber || item.VendorCode || '').trim(),
      minimum_order: String(vendor.MinimumOrderRequirement || '').trim(),
      lead_time: String(vendor.LeadTime || '').trim(),
      freight_terms: String(vendor.FrieghtTerms || vendor.FreightTerms || '').trim(),
    };

    const stockNumber = String(sku || item.StockNumber || item.CustomerStockNumber || '').trim();

    return {
      stock_number: stockNumber,
      title: String(item.ExpandedDescription || '').trim(),
      material_description: String(item.MaterialDescription || '').trim(),
      model_number: String(item.ManufactureNumber || '').trim(),
      vendor_name: String(item.VendorName || '').trim(),
      vendor_code: String(item.VendorCode || '').trim(),
      each_cost: eachCost,
      case_cost: caseCost,
      retail_price: retailPrice,
      store_retail: storeRetail,
      order_multiple: orderMultiple,
      unit_of_measure: String(item.UnitOfMeasure || '').trim(),
      case_pack: casePack,
      primary_upc: primaryUpc,
      upc_list: upcList,
      primary_image_url: primaryImg,
      image_urls: imageUrls,
      stock_indicator: String(item.StockIndicator || '').trim(),
      rsc_quantity: rscQuantity,
      is_rsc_available: Boolean(item.IsRscAvailable),
      is_dropship_available: Boolean(item.IsDropshipAvailable),
      each_weight: eachWeight,
      weight_uom: String(item.EachWeightUnitOfMeasure || item.WeightUOM || 'LB').trim(),
      romance_text: String(item.RomanceText || '').trim(),
      features,
      hierarchy,
      vendor_info: vendorInfo,
      raw_json: raw,
    };
  }

  public async fetchSku(sku: string, delayMs: number = 0): Promise<EJDSkuData> {
    const cleanSku = String(sku).trim();
    if (!cleanSku) {
      throw new Error('SKU cannot be empty.');
    }

    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }

    const targetUrl = EJD_ITEM_DETAIL_URL.replace('{sku}', encodeURIComponent(cleanSku));
    logger.info('EJD', `Navigating to EJD SKU ${cleanSku}: ${targetUrl}`);

    try {
      await this.page.goto(targetUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 35000,
      });
    } catch (err: any) {
      const curUrl = this.page.url();
      if (curUrl.includes('my.policy')) {
        throw new Error('SESSION_EXPIRED');
      }
      throw new Error(`Page navigation failed for SKU ${cleanSku}: ${err.message}`);
    }

    const currentUrl = this.page.url();
    const htmlContent = await this.page.content();
    if (this.isSessionExpired(htmlContent, currentUrl)) {
      throw new Error('SESSION_EXPIRED');
    }

    // 1. Direct JS evaluation
    let rawData: any = null;
    try {
      rawData = await this.page.evaluate(() => (window as any)._itemDetailViewModel);
    } catch (e) {
      logger.debug('EJD', `Direct JS evaluation failed for SKU ${cleanSku}`);
    }

    // 2. Regex fallback
    if (!rawData) {
      const match = htmlContent.match(/var\s+_itemDetailViewModel\s*=\s*(\{.*?\});\s*(?:let|<|var|\n)/s);
      if (match && match[1]) {
        try {
          rawData = JSON.parse(match[1]);
        } catch (e) {
          logger.debug('EJD', `Regex parsing failed for SKU ${cleanSku}`);
        }
      }
    }

    if (!rawData || !rawData.ItemDetail) {
      const lower = htmlContent.toLowerCase();
      if (lower.includes('not found') || lower.includes('no record') || lower.includes('0 records')) {
        throw new Error(`SKU ${cleanSku} not found in EJD portal.`);
      }
      throw new Error(`SKU ${cleanSku}: _itemDetailViewModel could not be extracted.`);
    }

    const skuData = this.parseViewModel(rawData, cleanSku);
    logger.info('EJD', `Extracted SKU ${cleanSku}: '${skuData.title}' ($${skuData.each_cost.toFixed(2)}, Stock: ${skuData.rsc_quantity})`);
    return skuData;
  }
}
