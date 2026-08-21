export type Verdict = 'PASS' | 'FAIL' | 'MANUAL_REVIEW';
export type MatchResult = 'YES' | 'NO' | 'PARTIAL' | 'N/A';
export type MarginVerdict = 'PASS' | 'WARNING' | 'FAIL';
export type ImageVerdict = 'PASS' | 'UNCERTAIN' | 'FAIL' | 'N/A';

export interface EJDImageInfo {
  url: string;
  is_primary?: boolean;
  thumb_url?: string;
  med_url?: string;
  high_url?: string;
}

export interface EJDHierarchy {
  department: string;
  category: string;
  subcategory: string;
  department_code: string;
  category_code: string;
  subcategory_code: string;
}

export interface EJDVendorInfo {
  vendor_name: string;
  vendor_number: string;
  minimum_order: string;
  lead_time: string;
  freight_terms: string;
}

export interface EJDSkuData {
  stock_number: string;
  title: string;
  material_description: string;
  model_number: string;
  vendor_name: string;
  vendor_code: string;
  each_cost: number;
  case_cost: number;
  retail_price: number;
  store_retail: number;
  order_multiple: number;
  unit_of_measure: string;
  case_pack: number;
  primary_upc: string;
  upc_list: string[];
  primary_image_url: string;
  image_urls: EJDImageInfo[];
  stock_indicator: string;
  rsc_quantity: number;
  is_rsc_available: boolean;
  is_dropship_available: boolean;
  each_weight: number;
  weight_uom: string;
  romance_text: string;
  features: string[];
  hierarchy: EJDHierarchy;
  vendor_info: EJDVendorInfo;
  raw_json?: any;
}

export interface WalmartItemData {
  item_id: string;
  sku: string;
  product_name: string;
  brand: string;
  model_number: string;
  manufacturer_part_number: string;
  upc: string;
  gtin: string;
  multipack_quantity: number;
  count_per_pack: number;
  price: number;
  currency: string;
  main_image_url: string;
  additional_images: string[];
  short_description: string;
  long_description: string;
  published_status: string;
  lifecycle_status: string;
  raw_json?: any;
}

export interface QCResult {
  reference_id: string;
  asin: string;
  item_id: string;
  input_upc: string;
  input_gtin: string;
  vendor_sku: string;
  walmart_id: string;
  overall_verdict: Verdict;

  vendor_title: string;
  walmart_title: string;
  title_match: MatchResult;
  title_similarity_score: number;

  vendor_model: string;
  walmart_model: string;
  model_match: MatchResult;

  vendor_pack_size: string;
  walmart_pack_size: string;
  pack_size_match: MatchResult;

  vendor_cost: number;
  walmart_price: number;
  estimated_gross_margin_pct: number;
  margin_verdict: MarginVerdict;

  vendor_upc: string;
  walmart_upc: string;
  upc_match: MatchResult;

  ejd_stock_qty: number;

  image_similarity_score: number;
  image_verdict: ImageVerdict;
  vendor_image_url: string;
  walmart_image_url: string;

  ai_verdict: string;
  ai_explanation: string;

  qc_timestamp: string;
  notes: string;
  errors: string[];
}

export interface InputItem {
  Reference_ID: string;
  ASIN: string;
  Vendor_SKU?: string;
  ITEM_ID: string;
  Walmart_ID?: string;
  UPC?: string;
  Walmart_UPC?: string;
  GTIN?: string;
  Walmart_GTIN?: string;
}

export interface LiveEventPayload {
  level: 'INFO' | 'WARNING' | 'ERROR' | 'SUCCESS' | 'DEBUG';
  tag: string;
  message: string;
  timestamp: string;
}

export interface BatchProgressPayload {
  current: number;
  total: number;
  rate: number;
  eta: string;
  passes: number;
  fails: number;
  reviews: number;
}
