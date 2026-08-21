import { QCThresholds } from '../types/config';
import { EJDSkuData, ImageVerdict, MarginVerdict, MatchResult, QCResult, Verdict, WalmartItemData } from '../types/models';
import { ImageHasher } from './imageHasher';
import {
  extractPackCountFromUOM,
  normalizeModelNumber,
  normalizeTitle,
  normalizeUpcGtin,
  tokenSetRatio,
  tokenSortRatio,
} from './textNormalize';

export class QCEngine {
  private thresholds: QCThresholds;

  constructor(thresholds?: QCThresholds) {
    this.thresholds = thresholds || {
      title_similarity_min: 0.70,
      target_margin_pct: 15.0,
      image_similarity_min: 70.0,
      image_review_min: 50.0,
      require_upc_match: false,
    };
  }

  public updateThresholds(thresholds: QCThresholds): void {
    this.thresholds = thresholds;
  }

  public compareTitles(ejdTitle: string, walmartTitle: string): { match: MatchResult; score: number } {
    if (!ejdTitle || !walmartTitle) {
      return { match: 'N/A', score: 0.0 };
    }

    const normEjd = normalizeTitle(ejdTitle);
    const normWm = normalizeTitle(walmartTitle);

    if (!normEjd || !normWm) {
      return { match: 'N/A', score: 0.0 };
    }

    const sortScore = tokenSortRatio(normEjd, normWm);
    const setScore = tokenSetRatio(normEjd, normWm);
    const combinedScore = Math.round((sortScore * 0.6 + setScore * 0.4) * 1000) / 1000;

    if (combinedScore >= this.thresholds.title_similarity_min) {
      return { match: 'YES', score: combinedScore };
    } else if (combinedScore >= this.thresholds.title_similarity_min * 0.75) {
      return { match: 'PARTIAL', score: combinedScore };
    } else {
      return { match: 'NO', score: combinedScore };
    }
  }

  public compareModels(ejdModel: string, wmModel: string, wmMpn: string = ''): MatchResult {
    const normEjd = normalizeModelNumber(ejdModel);
    const normWmModel = normalizeModelNumber(wmModel);
    const normWmMpn = normalizeModelNumber(wmMpn);

    if (!normEjd) return 'N/A';

    const targets = [normWmModel, normWmMpn].filter(Boolean);
    if (targets.length === 0) return 'N/A';

    // Exact match
    for (const t of targets) {
      if (normEjd === t) return 'YES';
    }

    // Substring match (if length >= 3)
    for (const t of targets) {
      if (normEjd.length >= 3 && (normEjd.includes(t) || t.includes(normEjd))) {
        return 'PARTIAL';
      }
    }

    return 'NO';
  }

  public comparePackSizes(
    ejdUom: string,
    ejdOrderMult: number,
    wmMultipack: number,
    wmCount: number
  ): { match: MatchResult; vendorDesc: string; walmartDesc: string } {
    const vendorPack = extractPackCountFromUOM(ejdUom, 1);
    const effectiveWmPack = Math.max(1, wmMultipack || 1) * (wmCount > 1 && (wmMultipack || 1) === 1 ? wmCount : 1);

    const vendorDesc = ejdUom ? `${ejdUom} (Pack: ${vendorPack})` : `Pack: ${vendorPack}`;
    const walmartDesc = `Multipack: ${wmMultipack || 1}, Count: ${wmCount || 1} (Effective: ${effectiveWmPack})`;

    if (vendorPack === effectiveWmPack) {
      return { match: 'YES', vendorDesc, walmartDesc };
    } else {
      return { match: 'NO', vendorDesc, walmartDesc };
    }
  }

  public compareUpcs(
    ejdUpcs: string[],
    ejdPrimaryUpc: string,
    wmUpc: string,
    wmGtin: string
  ): MatchResult {
    const allEjd = [...(ejdUpcs || [])];
    if (ejdPrimaryUpc && !allEjd.includes(ejdPrimaryUpc)) {
      allEjd.unshift(ejdPrimaryUpc);
    }

    const normEjdSet = new Set(allEjd.map(normalizeUpcGtin).filter(Boolean));
    const normWmTargets = new Set([normalizeUpcGtin(wmUpc), normalizeUpcGtin(wmGtin)].filter(Boolean));

    if (normEjdSet.size === 0 || normWmTargets.size === 0) {
      return 'N/A';
    }

    for (const upc of normEjdSet) {
      if (normWmTargets.has(upc)) {
        return 'YES';
      }
    }

    return 'NO';
  }

  public calculateMargin(ejdCost: number, walmartPrice: number): { marginPct: number; verdict: MarginVerdict } {
    if (walmartPrice <= 0) {
      return { marginPct: 0.0, verdict: 'FAIL' };
    }

    const marginPct = Math.round((((walmartPrice - ejdCost) / walmartPrice) * 100) * 10) / 10;

    if (marginPct < 0) {
      return { marginPct, verdict: 'FAIL' };
    } else if (marginPct >= this.thresholds.target_margin_pct) {
      return { marginPct, verdict: 'PASS' };
    } else {
      return { marginPct, verdict: 'WARNING' };
    }
  }

  public async evaluate(
    referenceId: string,
    ejd: EJDSkuData,
    walmart: WalmartItemData,
    compareImages: boolean = true
  ): Promise<QCResult> {
    const notes: string[] = [];
    const errors: string[] = [];

    // 1. Title Comparison
    const { match: titleMatch, score: titleScore } = this.compareTitles(ejd.title, walmart.product_name);

    // 2. Model Number Comparison
    const modelMatch = this.compareModels(ejd.model_number, walmart.model_number, walmart.manufacturer_part_number);

    // 3. Pack Size Reconciliation
    const { match: packMatch, vendorDesc, walmartDesc } = this.comparePackSizes(
      ejd.unit_of_measure,
      ejd.order_multiple,
      walmart.multipack_quantity,
      walmart.count_per_pack
    );

    // 4. UPC / GTIN Verification
    const upcMatch = this.compareUpcs(ejd.upc_list, ejd.primary_upc, walmart.upc, walmart.gtin);

    // 5. Margin Calculation
    const { marginPct, verdict: marginVerdict } = this.calculateMargin(ejd.each_cost, walmart.price);

    // 6. Image Comparison
    let imageScore = 0.0;
    let imageVerdict: ImageVerdict = 'N/A';

    if (compareImages && ejd.primary_image_url && walmart.main_image_url) {
      const imgRes = await ImageHasher.compareImageUrls(
        ejd.primary_image_url,
        walmart.main_image_url,
        this.thresholds.image_similarity_min,
        this.thresholds.image_review_min
      );
      imageScore = imgRes.score;
      imageVerdict = imgRes.verdict;
    }

    // ── Overall Verdict Resolution ──
    let overallVerdict: Verdict = 'MANUAL_REVIEW';

    // Instant Fail Triggers
    if (modelMatch === 'NO') {
      overallVerdict = 'FAIL';
      notes.push('Model Number Mismatch');
    } else if (packMatch === 'NO') {
      overallVerdict = 'FAIL';
      notes.push('Pack Size Mismatch');
    } else if (marginVerdict === 'FAIL') {
      overallVerdict = 'FAIL';
      notes.push(`Negative Margin (${marginPct}%)`);
    } else if (upcMatch === 'NO' && this.thresholds.require_upc_match) {
      overallVerdict = 'FAIL';
      notes.push('UPC Mismatch (Required)');
    }
    // Auto-Pass Conditions
    else if (
      (modelMatch === 'YES' || modelMatch === 'PARTIAL' || modelMatch === 'N/A') &&
      packMatch === 'YES' &&
      (upcMatch === 'YES' || upcMatch === 'N/A') &&
      marginVerdict === 'PASS' &&
      (titleMatch === 'YES' || titleMatch === 'PARTIAL') &&
      (imageVerdict === 'PASS' || imageVerdict === 'N/A')
    ) {
      if (modelMatch === 'N/A' && upcMatch !== 'YES' && titleMatch !== 'YES') {
        overallVerdict = 'MANUAL_REVIEW';
        notes.push('Missing Model and UPC; Title similarity inconclusive');
      } else {
        overallVerdict = 'PASS';
        notes.push('All Criteria Passed');
      }
    } else {
      overallVerdict = 'MANUAL_REVIEW';
      const reasons: string[] = [];
      if (upcMatch === 'NO') reasons.push('UPC Mismatch');
      if (marginVerdict === 'WARNING') reasons.push(`Low Margin (${marginPct}% < ${this.thresholds.target_margin_pct}%)`);
      if (titleMatch === 'NO') reasons.push(`Low Title Match (${Math.round(titleScore * 100)}%)`);
      if (imageVerdict === 'UNCERTAIN' || imageVerdict === 'FAIL') reasons.push(`Image Hash Review (${Math.round(imageScore)}%)`);
      notes.push(reasons.length > 0 ? reasons.join('; ') : 'Manual Review Required');
    }

    return {
      reference_id: referenceId,
      asin: ejd.stock_number,
      item_id: walmart.item_id || walmart.sku,
      input_upc: ejd.primary_upc,
      input_gtin: '',
      vendor_sku: ejd.stock_number,
      walmart_id: walmart.item_id || walmart.sku,
      overall_verdict: overallVerdict,
      vendor_title: ejd.title,
      walmart_title: walmart.product_name,
      title_match: titleMatch,
      title_similarity_score: titleScore,
      vendor_model: ejd.model_number,
      walmart_model: walmart.model_number || walmart.manufacturer_part_number,
      model_match: modelMatch,
      vendor_pack_size: vendorDesc,
      walmart_pack_size: walmartDesc,
      pack_size_match: packMatch,
      vendor_cost: ejd.each_cost,
      walmart_price: walmart.price,
      estimated_gross_margin_pct: marginPct,
      margin_verdict: marginVerdict,
      vendor_upc: ejd.primary_upc,
      walmart_upc: walmart.upc || walmart.gtin,
      upc_match: upcMatch,
      ejd_stock_qty: ejd.rsc_quantity,
      image_similarity_score: imageScore,
      image_verdict: imageVerdict,
      vendor_image_url: ejd.primary_image_url,
      walmart_image_url: walmart.main_image_url,
      ai_verdict: 'Not Run',
      ai_explanation: '',
      qc_timestamp: new Date().toISOString(),
      notes: notes.join('; '),
      errors,
    };
  }
}
