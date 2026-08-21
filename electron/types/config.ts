export interface EJDCredentials {
  username: string;
  password: string;
  target_store_number: string;
  target_store_name: string;
}

export interface WalmartCredentials {
  client_id: string;
  client_secret: string;
  channel_type: string;
  environment: string;
}

export interface ClaudeCredentials {
  api_key: string;
  model_name: string;
  enabled: boolean;
}

export interface QCThresholds {
  title_similarity_min: number; // e.g. 0.70
  target_margin_pct: number;    // e.g. 15.0
  image_similarity_min: number; // e.g. 70.0
  image_review_min: number;     // e.g. 50.0
  require_upc_match: boolean;
}

export interface BrowserSettings {
  headless: boolean;
  typing_delay_min_ms: number;
  typing_delay_max_ms: number;
  inter_sku_delay_min_s: number;
  inter_sku_delay_max_s: number;
  page_load_timeout_s: number;
  proxy_url: string;
  stealth_level: number;
}

export interface AppConfig {
  ejd: EJDCredentials;
  walmart: WalmartCredentials;
  claude: ClaudeCredentials;
  thresholds: QCThresholds;
  browser: BrowserSettings;
  theme: 'dark' | 'light';
  auto_export_path: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  ejd: {
    username: '',
    password: '',
    target_store_number: '34533',
    target_store_name: 'Amber Worldwide LLC',
  },
  walmart: {
    client_id: '',
    client_secret: '',
    channel_type: '',
    environment: 'production',
  },
  claude: {
    api_key: '',
    model_name: 'claude-3-haiku-20240307',
    enabled: false,
  },
  thresholds: {
    title_similarity_min: 0.70,
    target_margin_pct: 15.0,
    image_similarity_min: 70.0,
    image_review_min: 50.0,
    require_upc_match: false,
  },
  browser: {
    headless: true,
    typing_delay_min_ms: 50,
    typing_delay_max_ms: 120,
    inter_sku_delay_min_s: 2.0,
    inter_sku_delay_max_s: 5.0,
    page_load_timeout_s: 35,
    proxy_url: '',
    stealth_level: 3,
  },
  theme: 'dark',
  auto_export_path: '',
};
