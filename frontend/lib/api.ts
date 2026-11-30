import axios from 'axios';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

/* ---------------------------------- Types --------------------------------- */

export interface Health {
  status: string;
  dataset_loaded: boolean;
  dataset_filename: string;
  rows: number;
  last_processed: string | null;
  error?: string | null;
}

export interface DatasetInfo {
  filename: string;
  sheet: string;
  original_rows: number;
  cleaned_rows: number;
  duplicates_removed: number;
  missing_values: number;
  corrected_values: number;
  validation_issues: number;
  quality_score: number;
  quality_score_formula: string;
  date_min: string;
  date_max: string;
  channels: string[];
}

export interface Overview {
  total_journeys: number;
  total_conversions: number;
  conversion_rate: number;
  total_revenue_inr: number;
  total_ad_spend_inr: number;
  overall_roas: number;
  unique_customers: number;
  avg_touchpoints: number;
  avg_session_duration_sec: number;
  avg_order_value_inr: number;
}

export interface MarkovAttribution {
  channel: string;
  removal_effect: number;
  attribution_pct: number;
}

export interface Markov {
  baseline_conversion_probability: number;
  attribution: MarkovAttribution[];
  transition_states?: any[];
  transition_matrix?: any;
  transitions?: any[];
  network?: { nodes: any[]; links: any[] };
  note?: string;
}

export interface ShapleyAttribution {
  channel: string;
  credit: number;
  attribution_pct: number;
}

export interface Shapley {
  method: string;
  total_credit: number;
  attribution: ShapleyAttribution[];
  note?: string;
}

export interface Comparison {
  channels: {
    channel: string;
    markov_pct: number;
    shapley_pct: number;
    diff_pp: number;
  }[];
  largest_disagreement: any;
  explanations: string[];
}

export interface RoasChannel {
  channel: string;
  revenue_inr: number;
  ad_spend_inr: number;
  roas: number;
  journeys: number;
}

export interface RoasMonth {
  month: string;
  revenue_inr: number;
  ad_spend_inr: number;
  roas: number;
  partial: boolean;
}

export interface Roas {
  overall_roas: number;
  total_revenue_inr: number;
  total_ad_spend_inr: number;
  allocation_note: string;
  channels: RoasChannel[];
  monthly: RoasMonth[];
  highest_roas_channel: string;
  lowest_roas_channel: string;
  avg_order_value_inr: number;
}

export interface FunnelStage {
  stage: string;
  key: string;
  count: number;
  pct_of_total: number;
  step_conversion_pct: number;
  drop_off: number;
  drop_off_pct: number;
}

export interface Funnel {
  stages: FunnelStage[];
  overall_conversion_rate: number;
  inconsistent_journeys: number;
}

export interface TopPath {
  path: string;
  count: number;
  conversions: number;
  conversion_rate: number;
}

export interface JourneyDistribution {
  total_converting: number;
  total_non_converting: number;
  avg_touchpoints: number;
  top_paths: TopPath[];
  channel_touchpoints: {
    channel: string;
    appearances: number;
    journeys: number;
    conversions: number;
  }[];
  touchpoint_distribution: { touchpoints: number; journeys: number }[];
}

export interface Insight {
  id: string;
  title: string;
  finding: string;
  recommendation: string;
  confidence: number;
  category: string;
}

export interface Cleaning {
  log: { step: string; detail: string; affected: number }[];
  validation_report: any;
  previews: { original: any[]; cleaned: any[] };
}

export interface Analytics {
  generated_at: string;
  dataset: DatasetInfo;
  overview: Overview;
  markov: Markov;
  shapley: Shapley;
  comparison: Comparison;
  roas: Roas;
  funnel: Funnel;
  journey_distribution: JourneyDistribution;
  insights: Insight[];
  cleaning: Cleaning;
}

export interface DataParams {
  page?: number;
  page_size?: number;
  search?: string;
  channel?: string;
  city?: string;
  device?: string;
  converted?: boolean | string;
  date_from?: string;
  date_to?: string;
}

export interface DataResponse {
  total: number;
  page: number;
  page_size: number;
  pages: number;
  records: any[];
}

/* --------------------------------- Functions -------------------------------- */

export const getHealth = (): Promise<Health> =>
  api.get<Health>('/api/health').then((r) => r.data);

export const getAnalytics = (): Promise<Analytics> =>
  api.get<Analytics>('/api/analytics').then((r) => r.data);

export const getData = (params: DataParams = {}): Promise<DataResponse> =>
  api.get<DataResponse>('/api/data', { params }).then((r) => r.data);

export const postUpload = (file: File): Promise<any> => {
  const form = new FormData();
  form.append('file', file);
  return api.post('/api/upload', form).then((r) => r.data);
};

export const exportCleanedUrl = (): string => `${API_BASE}/api/export/cleaned`;

export const postRecalculate = (): Promise<any> =>
  api.post('/api/recalculate').then((r) => r.data);
