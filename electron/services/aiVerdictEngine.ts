import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import Anthropic from '@anthropic-ai/sdk';
import { ClaudeCredentials } from '../types/config';
import { EJDSkuData, QCResult, WalmartItemData } from '../types/models';
import { logger } from './loggerService';

const AI_USAGE_FILE = path.join(os.homedir(), '.walmart_emry_qc', 'ai_usage.json');

const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
  'claude-3-5-haiku-20241022': { input: 0.80, output: 4.00 },
  'claude-3-sonnet-20240229': { input: 3.00, output: 15.00 },
  'claude-3-5-sonnet-20241022': { input: 3.00, output: 15.00 },
  'claude-3-opus-20240229': { input: 15.00, output: 75.00 },
};

const SYSTEM_PROMPT = `You are an expert e-commerce catalog auditor and product matching specialist.
Your task is to determine whether a Vendor Product Catalog entry (from Emery Jensen Distribution) represents the EXACT SAME physical product as a Walmart Marketplace listing.

Analyze:
1. Brand & Title equivalence (ignoring minor keyword ordering or formatting differences)
2. Model Number / MPN alignment
3. Pack Size / Count / Volume (CRITICAL: A 1-pack vs 3-pack is a DIFFERENT product / Mismatch)
4. Unit of Measure & weight specifications

Respond ONLY in valid JSON format with the following keys:
{
  "verdict": "Same Product" | "Different Product" | "Uncertain",
  "recommended_qc_status": "PASS" | "FAIL" | "MANUAL_REVIEW",
  "confidence": 0.0 to 1.0,
  "explanation": "Brief 1-2 sentence explanation of your decision"
}`;

export interface AIUsageStats {
  total_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  verdicts: {
    'Same Product': number;
    'Different Product': number;
    'Uncertain': number;
    'Error': number;
  };
  recent_evaluations: Array<{
    timestamp: string;
    sku: string;
    title: string;
    model: string;
    prompt_tokens: number;
    completion_tokens: number;
    cost_usd: number;
    verdict: string;
    explanation: string;
  }>;
}

export class AIVerdictEngine {
  private creds: ClaudeCredentials;
  private client: Anthropic | null = null;

  constructor(credentials?: ClaudeCredentials) {
    this.creds = credentials || {
      api_key: '',
      model_name: 'claude-3-haiku-20240307',
      enabled: false,
    };
    if (this.creds.api_key) {
      this.initClient();
    }
  }

  private initClient(): void {
    try {
      this.client = new Anthropic({
        apiKey: this.creds.api_key.trim(),
      });
    } catch (e: any) {
      logger.warn('AI', `Failed to initialize Anthropic client: ${e.message}`);
      this.client = null;
    }
  }

  public updateCredentials(credentials: ClaudeCredentials): void {
    this.creds = credentials;
    if (this.creds.api_key) {
      this.initClient();
    } else {
      this.client = null;
    }
  }

  public static getUsageStats(): AIUsageStats {
    const defaultStats: AIUsageStats = {
      total_calls: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0,
      estimated_cost_usd: 0.0,
      verdicts: {
        'Same Product': 0,
        'Different Product': 0,
        'Uncertain': 0,
        'Error': 0,
      },
      recent_evaluations: [],
    };

    if (!fs.existsSync(AI_USAGE_FILE)) return defaultStats;
    try {
      const raw = fs.readFileSync(AI_USAGE_FILE, 'utf8');
      return { ...defaultStats, ...JSON.parse(raw) };
    } catch (e) {
      return defaultStats;
    }
  }

  public static recordUsage(params: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    verdict: string;
    sku: string;
    title: string;
    explanation: string;
  }): void {
    const stats = this.getUsageStats();
    const { model, promptTokens, completionTokens, verdict, sku, title, explanation } = params;

    stats.total_calls++;
    stats.prompt_tokens += promptTokens;
    stats.completion_tokens += completionTokens;
    stats.total_tokens += promptTokens + completionTokens;

    const pricing = MODEL_PRICING[model] || { input: 0.80, output: 4.00 };
    const cost =
      (promptTokens / 1_000_000) * pricing.input + (completionTokens / 1_000_000) * pricing.output;
    stats.estimated_cost_usd = Math.round((stats.estimated_cost_usd + cost) * 100000) / 100000;

    const vKey = (verdict in stats.verdicts ? verdict : 'Uncertain') as keyof typeof stats.verdicts;
    stats.verdicts[vKey] = (stats.verdicts[vKey] || 0) + 1;

    const now = new Date();
    const timeStr = now.toISOString().replace('T', ' ').substring(0, 19);

    stats.recent_evaluations.unshift({
      timestamp: timeStr,
      sku,
      title: title.substring(0, 60),
      model,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      cost_usd: Math.round(cost * 100000) / 100000,
      verdict,
      explanation,
    });

    if (stats.recent_evaluations.length > 200) {
      stats.recent_evaluations = stats.recent_evaluations.slice(0, 200);
    }

    try {
      const dir = path.dirname(AI_USAGE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(AI_USAGE_FILE, JSON.stringify(stats, null, 2), 'utf8');
    } catch (e: any) {
      logger.warn('AI', `Failed to persist AI usage: ${e.message}`);
    }
  }

  public static resetUsage(): boolean {
    try {
      if (fs.existsSync(AI_USAGE_FILE)) {
        fs.unlinkSync(AI_USAGE_FILE);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  public async evaluateSingle(
    ejd: EJDSkuData,
    walmart: WalmartItemData,
    qcResult?: QCResult
  ): Promise<{ verdict: string; explanation: string; recommendedStatus: 'PASS' | 'FAIL' | 'MANUAL_REVIEW' }> {
    if (!this.creds.api_key || !this.creds.api_key.trim()) {
      return {
        verdict: 'Not Run',
        explanation: 'Claude API key not configured.',
        recommendedStatus: 'MANUAL_REVIEW',
      };
    }

    if (!this.client) {
      this.initClient();
      if (!this.client) {
        return {
          verdict: 'Error',
          explanation: 'Anthropic client could not be initialized.',
          recommendedStatus: 'MANUAL_REVIEW',
        };
      }
    }

    const userContent = `VENDOR PRODUCT (EJD):
- SKU: ${ejd.stock_number}
- Title: ${ejd.title}
- Material Desc: ${ejd.material_description}
- Model / MFR #: ${ejd.model_number}
- Vendor Name: ${ejd.vendor_name}
- Unit of Measure: ${ejd.unit_of_measure}
- Order Multiple: ${ejd.order_multiple}
- Case Pack: ${ejd.case_pack}
- Weight: ${ejd.each_weight} ${ejd.weight_uom}
- UPC: ${ejd.primary_upc}
- Features: ${(ejd.features || []).slice(0, 3).join(', ')}

WALMART PRODUCT:
- Item ID: ${walmart.item_id}
- SKU: ${walmart.sku}
- Title: ${walmart.product_name}
- Brand: ${walmart.brand}
- Model Number: ${walmart.model_number}
- MPN: ${walmart.manufacturer_part_number}
- Multipack Qty: ${walmart.multipack_quantity}
- Count Per Pack: ${walmart.count_per_pack}
- UPC / GTIN: ${walmart.upc || walmart.gtin}
- Listed Price: $${walmart.price.toFixed(2)}

DETERMINISTIC QC FLAGS:
- Title Score: ${qcResult ? (qcResult.title_similarity_score * 100).toFixed(0) + '%' : 'N/A'}
- Model Match: ${qcResult ? qcResult.model_match : 'N/A'}
- Pack Size Match: ${qcResult ? qcResult.pack_size_match : 'N/A'}
- Notes: ${qcResult ? qcResult.notes : 'N/A'}`;

    const modelToUse = this.creds.model_name || 'claude-3-haiku-20240307';

    try {
      const response = await this.client.messages.create({
        model: modelToUse,
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userContent }],
        temperature: 0.0,
      });

      const promptTokens = response.usage?.input_tokens || 350;
      const completionTokens = response.usage?.output_tokens || 60;

      let rawText = '';
      if (response.content && response.content.length > 0 && response.content[0].type === 'text') {
        rawText = response.content[0].text.trim();
      }

      if (rawText.startsWith('```json')) rawText = rawText.substring(7);
      if (rawText.startsWith('```')) rawText = rawText.substring(3);
      if (rawText.endsWith('```')) rawText = rawText.substring(0, rawText.length - 3);

      const parsed = JSON.parse(rawText.trim());
      const verdict = parsed.verdict || 'Uncertain';
      const explanation = parsed.explanation || '';
      const recommendedStatus = parsed.recommended_qc_status || 'MANUAL_REVIEW';

      AIVerdictEngine.recordUsage({
        model: modelToUse,
        promptTokens,
        completionTokens,
        verdict,
        sku: ejd.stock_number,
        title: ejd.title,
        explanation,
      });

      return { verdict, explanation, recommendedStatus };
    } catch (err: any) {
      logger.error('AI', `Claude API evaluation failed for SKU ${ejd.stock_number}: ${err.message}`);
      AIVerdictEngine.recordUsage({
        model: modelToUse,
        promptTokens: 300,
        completionTokens: 0,
        verdict: 'Error',
        sku: ejd.stock_number,
        title: ejd.title,
        explanation: err.message,
      });
      return { verdict: 'Error', explanation: `API Error: ${err.message}`, recommendedStatus: 'MANUAL_REVIEW' };
    }
  }

  public async resolveQCResult(
    qcResult: QCResult,
    ejd: EJDSkuData,
    walmart: WalmartItemData
  ): Promise<QCResult> {
    if (!this.creds.enabled || !this.creds.api_key) {
      return qcResult;
    }

    if (qcResult.overall_verdict === 'MANUAL_REVIEW') {
      const ai = await this.evaluateSingle(ejd, walmart, qcResult);
      qcResult.ai_verdict = ai.verdict;
      qcResult.ai_explanation = ai.explanation;

      if (ai.recommendedStatus === 'PASS') {
        qcResult.overall_verdict = 'PASS';
        qcResult.notes += ` [AI Approved: ${ai.explanation}]`;
      } else if (ai.recommendedStatus === 'FAIL') {
        qcResult.overall_verdict = 'FAIL';
        qcResult.notes += ` [AI Rejected: ${ai.explanation}]`;
      }
    }

    return qcResult;
  }
}
