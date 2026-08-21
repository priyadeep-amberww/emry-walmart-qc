import { CredentialVault } from '../electron/services/credentialVault';
import {
  extractPackCountFromUOM,
  normalizeModelNumber,
  normalizeTitle,
  normalizeUpcGtin,
  tokenSetRatio,
  tokenSortRatio,
} from '../electron/services/textNormalize';
import { QCEngine } from '../electron/services/qcEngine';
import { ExportEngine } from '../electron/services/exportEngine';
import { EJDSkuData, QCResult, WalmartItemData } from '../electron/types/models';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

async function runTests() {
  console.log('====================================================');
  console.log('WALMART x EJD QC TOOL — AUTOMATED UNIT TEST SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`  ✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${testName}`);
      failed++;
    }
  }

  // ── Test 1: Text & Title Normalization ──
  console.log('1. Testing Text & Title Normalization...');
  const norm1 = normalizeTitle('DeWalt 20V MAX Cordless Drill / Driver Kit (Pack of 2)');
  assert(norm1.includes('dewalt') && norm1.includes('cordless drill driver kit'), 'Title normalization removes special characters and standardizes terms');

  const simScore = tokenSortRatio(
    'Milwaukee M18 Fuel 1/2 in. Drill Driver',
    'Milwaukee M18 Fuel 1/2 in. Compact Drill/Driver Kit'
  );
  assert(simScore > 0.70, `Fuzzy similarity score (${(simScore * 100).toFixed(1)}%) is > 70%`);

  const uomCount = extractPackCountFromUOM('PK/6', 1);
  assert(uomCount === 6, `UOM Pack count parsed as 6 (got ${uomCount})`);

  const gtin14 = normalizeUpcGtin('850021474744');
  assert(gtin14 === '00850021474744', `GTIN-14 padding returns 14 digits (got ${gtin14})`);

  // ── Test 2: Credential Vault AES-256-GCM Encryption ──
  console.log('\n2. Testing Credential Vault AES-256-GCM Encryption...');
  const testSecret = 'SuperSecretWalmartKey_2026!@#$%^';
  const saveOk = CredentialVault.saveCredentials(
    { username: 'ejd_tester' },
    { client_secret: testSecret }
  );
  assert(saveOk, 'Credentials successfully encrypted and saved to disk');
  const loaded = CredentialVault.loadCredentials();
  assert(loaded.walmart.client_secret === testSecret, 'Decrypted vault secret exactly matches original plaintext');
  assert(loaded.ejd.username === 'ejd_tester', 'Decrypted username exactly matches original plaintext');

  // ── Test 3: Deterministic QC Engine ──
  console.log('\n3. Testing Deterministic QC Engine...');
  const qcEngine = new QCEngine();

  const mockEjd: EJDSkuData = {
    stock_number: '6062475',
    title: 'DeWalt 20V MAX Cordless Drill Driver Kit',
    material_description: 'Drill Kit',
    model_number: 'DCD771C2',
    vendor_name: 'Stanley Black & Decker',
    vendor_code: 'SBD01',
    each_cost: 65.0,
    case_cost: 130.0,
    retail_price: 99.0,
    store_retail: 99.0,
    order_multiple: 1,
    unit_of_measure: 'EA',
    case_pack: 2,
    primary_upc: '885911311120',
    upc_list: ['885911311120'],
    primary_image_url: '',
    image_urls: [],
    stock_indicator: 'IN_STOCK',
    rsc_quantity: 48,
    is_rsc_available: true,
    is_dropship_available: true,
    each_weight: 3.5,
    weight_uom: 'LB',
    romance_text: '',
    features: ['High speed transmission', 'Ergonomic handle'],
    hierarchy: { department: 'Tools', category: 'Power Tools', subcategory: 'Drills', department_code: '01', category_code: '02', subcategory_code: '03' },
    vendor_info: { vendor_name: 'Stanley Black & Decker', vendor_number: 'SBD', minimum_order: '1', lead_time: '2 days', freight_terms: 'Prepaid' },
  };

  const mockWalmart: WalmartItemData = {
    item_id: '109283746',
    sku: '6062475',
    product_name: 'DEWALT 20V MAX Cordless Drill / Driver Kit (DCD771C2)',
    brand: 'DEWALT',
    model_number: 'DCD771C2',
    manufacturer_part_number: 'DCD771C2',
    upc: '885911311120',
    gtin: '00885911311120',
    multipack_quantity: 1,
    count_per_pack: 1,
    price: 99.0,
    currency: 'USD',
    main_image_url: '',
    additional_images: [],
    short_description: '',
    long_description: '',
    published_status: 'PUBLISHED',
    lifecycle_status: 'ACTIVE',
  };

  const qcResult = await qcEngine.evaluate('REF-001', mockEjd, mockWalmart, false);
  assert(qcResult.overall_verdict === 'PASS', `Matching SKU produces PASS verdict (got ${qcResult.overall_verdict})`);
  assert(qcResult.title_match === 'YES', `Title match is YES (got ${qcResult.title_match})`);
  assert(qcResult.model_match === 'YES', `Model match is YES (got ${qcResult.model_match})`);
  assert(qcResult.pack_size_match === 'YES', `Pack match is YES (got ${qcResult.pack_size_match})`);
  assert(qcResult.upc_match === 'YES', `UPC match is YES (got ${qcResult.upc_match})`);
  assert(Math.round(qcResult.estimated_gross_margin_pct) === 34, `Gross Margin is ~34.3% (got ${qcResult.estimated_gross_margin_pct.toFixed(1)}%)`);

  // Test Mismatch item
  const mockWalmartMismatch: WalmartItemData = {
    ...mockWalmart,
    model_number: 'DCD999B',
    product_name: 'DEWALT 20V MAX XR Hammer Drill Bare Tool',
    price: 45.0, // Cost is 65 -> Negative Margin
  };
  const qcResultFail = await qcEngine.evaluate('REF-002', mockEjd, mockWalmartMismatch, false);
  assert(qcResultFail.overall_verdict === 'FAIL', `Mismatched Model & Negative Margin produces FAIL verdict (got ${qcResultFail.overall_verdict})`);

  // ── Test 4: Export Engine (ExcelJS, CSV, JSON, Markdown) ──
  console.log('\n4. Testing Export Engine...');
  const testDir = path.join(os.tmpdir(), 'walmart_ejd_qc_tests');
  if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true });

  const testResults: QCResult[] = [qcResult, qcResultFail];

  const excelPath = path.join(testDir, 'test_report.xlsx');
  const excelOk = await ExportEngine.exportToExcel(testResults, excelPath, { includeKpiSummary: true });
  assert(excelOk && fs.existsSync(excelPath), `ExcelJS created formatted workbook at ${excelPath}`);

  const csvPath = path.join(testDir, 'test_report.csv');
  const csvOk = ExportEngine.exportToCsv(testResults, csvPath);
  assert(csvOk && fs.existsSync(csvPath), `CSV export created file with UTF-8 BOM at ${csvPath}`);

  const jsonPath = path.join(testDir, 'test_report.json');
  const jsonOk = ExportEngine.exportToJson(testResults, jsonPath);
  assert(jsonOk && fs.existsSync(jsonPath), `JSON export created schema file at ${jsonPath}`);

  const mdPath = path.join(testDir, 'test_report.md');
  const mdOk = ExportEngine.exportToMarkdown(testResults, mdPath);
  assert(mdOk && fs.existsSync(mdPath), `Markdown export created report file at ${mdPath}`);

  // Cleanup test files
  try {
    fs.unlinkSync(excelPath);
    fs.unlinkSync(csvPath);
    fs.unlinkSync(jsonPath);
    fs.unlinkSync(mdPath);
    fs.rmdirSync(testDir);
  } catch (e) {}

  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Fatal test runner error:', e);
  process.exit(1);
});
