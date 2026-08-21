import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import Papa from 'papaparse';
import { QCResult } from '../types/models';
import { logger } from './loggerService';

export const EXPORT_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'Reference_ID', label: 'Reference ID' },
  { key: 'ASIN', label: 'ASIN' },
  { key: 'ITEM_ID', label: 'ITEM-ID' },
  { key: 'UPC', label: 'UPC' },
  { key: 'GTIN', label: 'GTIN' },
  { key: 'Overall_Verdict', label: 'Overall Verdict' },
  { key: 'Vendor_Title', label: 'Vendor Title' },
  { key: 'Walmart_Title', label: 'Walmart Title' },
  { key: 'Title_Match', label: 'Title Match' },
  { key: 'Vendor_Model', label: 'Vendor Model / MPN' },
  { key: 'Walmart_Model', label: 'Walmart Model / MPN' },
  { key: 'Model_Match', label: 'Model Match' },
  { key: 'Vendor_Pack_Size', label: 'Vendor Pack Size' },
  { key: 'Walmart_Pack_Size', label: 'Walmart Pack Size' },
  { key: 'Pack_Size_Match', label: 'Pack Size Match' },
  { key: 'Vendor_Cost', label: 'Vendor Cost ($)' },
  { key: 'Walmart_Price', label: 'Walmart Price ($)' },
  { key: 'Estimated_Gross_Margin_%', label: 'Gross Margin (%)' },
  { key: 'Vendor_UPC', label: 'Vendor UPC' },
  { key: 'Walmart_UPC_GTIN', label: 'Walmart UPC / GTIN' },
  { key: 'UPC_Match', label: 'UPC Match' },
  { key: 'EJD_Stock_Qty', label: 'EJD Stock Qty' },
  { key: 'Image_Similarity_Score', label: 'Image Sim (%)' },
  { key: 'AI_Verdict', label: 'AI Verdict' },
  { key: 'QC_Timestamp', label: 'QC Timestamp' },
  { key: 'Notes', label: 'Notes & Diagnostics' },
];

export function resultToExportDict(r: QCResult): Record<string, any> {
  return {
    Reference_ID: r.reference_id,
    ASIN: r.asin || r.vendor_sku,
    ITEM_ID: r.item_id || r.walmart_id,
    UPC: r.input_upc || r.vendor_upc || r.walmart_upc,
    GTIN: r.input_gtin,
    Overall_Verdict: r.overall_verdict,
    Vendor_Title: r.vendor_title,
    Walmart_Title: r.walmart_title,
    Title_Match: r.title_match,
    Vendor_Model: r.vendor_model,
    Walmart_Model: r.walmart_model,
    Model_Match: r.model_match,
    Vendor_Pack_Size: r.vendor_pack_size,
    Walmart_Pack_Size: r.walmart_pack_size,
    Pack_Size_Match: r.pack_size_match,
    Vendor_Cost: r.vendor_cost,
    Walmart_Price: r.walmart_price,
    'Estimated_Gross_Margin_%': r.estimated_gross_margin_pct,
    Vendor_UPC: r.vendor_upc,
    Walmart_UPC_GTIN: r.walmart_upc,
    UPC_Match: r.upc_match,
    EJD_Stock_Qty: r.ejd_stock_qty,
    Image_Similarity_Score: r.image_similarity_score,
    AI_Verdict: r.ai_verdict,
    QC_Timestamp: r.qc_timestamp,
    Notes: r.notes,
  };
}

export class ExportEngine {
  public static async exportToExcel(
    results: QCResult[],
    outputPath: string,
    options?: { includeKpiSummary?: boolean; selectedColumns?: string[] }
  ): Promise<boolean> {
    try {
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Walmart x EJD QC Tool (Amber Worldwide LLC)';
      workbook.created = new Date();

      const activeColumns = options?.selectedColumns && options.selectedColumns.length > 0
        ? EXPORT_COLUMNS.filter((c) => options.selectedColumns!.includes(c.key))
        : EXPORT_COLUMNS;

      // ── Sheet 1: QC Results ──
      const sheet = workbook.addWorksheet('QC Results', {
        views: [{ showGridLines: true, state: 'frozen', ySplit: 1 }],
      });

      // Header row
      sheet.columns = activeColumns.map((col) => ({
        header: col.label,
        key: col.key,
        width: 18,
      }));

      const headerRow = sheet.getRow(1);
      headerRow.height = 28;
      headerRow.font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1F4E79' },
      };

      const thinBorder: Partial<ExcelJS.Borders> = {
        top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        right: { style: 'thin', color: { argb: 'FFD9D9D9' } },
      };

      headerRow.eachCell((cell) => {
        cell.border = thinBorder;
      });

      // Add Data Rows
      for (const res of results) {
        const rowDict = resultToExportDict(res);
        const rowData: Record<string, any> = {};
        for (const col of activeColumns) {
          if (col.key === 'Estimated_Gross_Margin_%') {
            rowData[col.key] = res.estimated_gross_margin_pct / 100.0;
          } else {
            rowData[col.key] = rowDict[col.key];
          }
        }

        const addedRow = sheet.addRow(rowData);
        addedRow.height = 22;
        addedRow.font = { name: 'Segoe UI', size: 10 };

        // Conditional Verdict Fill
        let rowFillColor = 'FFFFFFFF';
        if (res.overall_verdict === 'PASS') rowFillColor = 'FFE2EFDA'; // soft green
        else if (res.overall_verdict === 'FAIL') rowFillColor = 'FFFCE4D6'; // soft red
        else rowFillColor = 'FFFFF2CC'; // soft yellow

        addedRow.eachCell((cell, colNumber) => {
          cell.border = thinBorder;
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: rowFillColor },
          };

          const colKey = activeColumns[colNumber - 1]?.key;
          if (colKey === 'Vendor_Cost' || colKey === 'Walmart_Price') {
            cell.numFmt = '$#,##0.00';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else if (colKey === 'Estimated_Gross_Margin_%') {
            cell.numFmt = '0.0%';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else if (colKey === 'EJD_Stock_Qty' || colKey === 'Image_Similarity_Score') {
            cell.numFmt = '#,##0';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else if (
            ['Overall_Verdict', 'Title_Match', 'Model_Match', 'Pack_Size_Match', 'UPC_Match', 'AI_Verdict'].includes(
              colKey
            )
          ) {
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
          } else {
            cell.alignment = { vertical: 'middle', horizontal: 'left' };
          }
        });
      }

      // Auto-adjust column widths
      activeColumns.forEach((col, idx) => {
        let maxLen = col.label.length;
        results.forEach((r) => {
          const dict = resultToExportDict(r);
          const valStr = String(dict[col.key] || '');
          if (valStr.length > maxLen) maxLen = valStr.length;
        });
        sheet.getColumn(idx + 1).width = Math.min(Math.max(maxLen + 4, 14), 45);
      });

      // ── Sheet 2: Executive Summary ──
      if (options?.includeKpiSummary !== false) {
        const sumSheet = workbook.addWorksheet('Executive Summary', {
          views: [{ showGridLines: true }],
        });

        const total = results.length;
        const passes = results.filter((r) => r.overall_verdict === 'PASS').length;
        const fails = results.filter((r) => r.overall_verdict === 'FAIL').length;
        const reviews = results.filter((r) => r.overall_verdict === 'MANUAL_REVIEW').length;
        const passRate = total > 0 ? passes / total : 0;
        const failRate = total > 0 ? fails / total : 0;
        const reviewRate = total > 0 ? reviews / total : 0;

        const margins = results.filter((r) => r.walmart_price > 0).map((r) => r.estimated_gross_margin_pct);
        const avgMargin = margins.length > 0 ? margins.reduce((a, b) => a + b, 0) / margins.length / 100.0 : 0.0;

        sumSheet.getCell('B2').value = 'QC BATCH EXECUTIVE SUMMARY';
        sumSheet.getCell('B2').font = { name: 'Segoe UI', size: 14, bold: true, color: { argb: 'FF1F4E79' } };

        sumSheet.getCell('B3').value = `Generated: ${new Date().toISOString().replace('T', ' ').substring(0, 19)}`;
        sumSheet.getCell('B3').font = { name: 'Segoe UI', size: 10, italic: true, color: { argb: 'FF595959' } };

        const kpis: Array<[string, any, string]> = [
          ['Total Items Processed', total, '#,##0'],
          ['Passed (Auto Approved)', passes, '#,##0'],
          ['Pass Rate', passRate, '0.0%'],
          ['Failed (Rejected)', fails, '#,##0'],
          ['Fail Rate', failRate, '0.0%'],
          ['Manual Review Required', reviews, '#,##0'],
          ['Review Rate', reviewRate, '0.0%'],
          ['Average Gross Margin', avgMargin, '0.0%'],
        ];

        kpis.forEach(([label, val, fmt], i) => {
          const rowNum = 5 + i;
          const labelCell = sumSheet.getCell(`B${rowNum}`);
          labelCell.value = label;
          labelCell.font = { name: 'Segoe UI', size: 11, bold: true };
          labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
          labelCell.border = thinBorder;

          const valCell = sumSheet.getCell(`C${rowNum}`);
          valCell.value = val;
          valCell.font = { name: 'Segoe UI', size: 11, bold: true };
          valCell.numFmt = fmt;
          valCell.alignment = { horizontal: 'right' };
          valCell.border = thinBorder;
        });

        sumSheet.getColumn('B').width = 30;
        sumSheet.getColumn('C').width = 18;
      }

      await workbook.xlsx.writeFile(outputPath);
      logger.info('EXPORT', `Exported ${results.length} records to Excel workbook: ${outputPath}`);
      return true;
    } catch (err: any) {
      logger.error('EXPORT', `Excel export failed: ${err.message}`);
      return false;
    }
  }

  public static exportToCsv(
    results: QCResult[],
    outputPath: string,
    selectedColumns?: string[]
  ): boolean {
    try {
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const activeColumns = selectedColumns && selectedColumns.length > 0
        ? EXPORT_COLUMNS.filter((c) => selectedColumns.includes(c.key))
        : EXPORT_COLUMNS;

      const rows = results.map((r) => {
        const d = resultToExportDict(r);
        const filtered: Record<string, any> = {};
        for (const col of activeColumns) {
          filtered[col.label] = d[col.key];
        }
        return filtered;
      });

      const csv = Papa.unparse(rows, { header: true });
      fs.writeFileSync(outputPath, '\ufeff' + csv, 'utf8'); // UTF-8 BOM for Excel compatibility
      logger.info('EXPORT', `Exported ${results.length} records to CSV: ${outputPath}`);
      return true;
    } catch (err: any) {
      logger.error('EXPORT', `CSV export failed: ${err.message}`);
      return false;
    }
  }

  public static exportToJson(results: QCResult[], outputPath: string): boolean {
    try {
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const data = results.map(resultToExportDict);
      fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), 'utf8');
      logger.info('EXPORT', `Exported ${results.length} records to JSON: ${outputPath}`);
      return true;
    } catch (err: any) {
      logger.error('EXPORT', `JSON export failed: ${err.message}`);
      return false;
    }
  }

  public static exportToMarkdown(results: QCResult[], outputPath: string): boolean {
    try {
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const lines: string[] = [
        `# Walmart × Emery Jensen Distribution (EJD) QC Audit Report`,
        `**Generated:** ${new Date().toISOString().replace('T', ' ').substring(0, 19)}  `,
        `**Total Processed Records:** ${results.length}  `,
        '',
        '| Reference ID | Vendor SKU | Walmart ID | Verdict | Vendor Title | Walmart Price | Margin % | Notes |',
        '|:---|:---|:---|:---|:---|:---|:---|:---|',
      ];

      for (const r of results) {
        lines.push(
          `| ${r.reference_id} | ${r.vendor_sku} | ${r.walmart_id} | **${r.overall_verdict}** | ${(r.vendor_title || '').substring(0, 30)} | $${r.walmart_price.toFixed(2)} | ${r.estimated_gross_margin_pct.toFixed(1)}% | ${r.notes} |`
        );
      }

      fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');
      logger.info('EXPORT', `Exported ${results.length} records to Markdown: ${outputPath}`);
      return true;
    } catch (err: any) {
      logger.error('EXPORT', `Markdown export failed: ${err.message}`);
      return false;
    }
  }
}
