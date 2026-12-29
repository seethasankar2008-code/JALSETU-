export type Lang = 'en' | 'ta';

export type ProvenanceStatus =
  | 'verified_reference'
  | 'measured'
  | 'imported'
  | 'manually_verified'
  | 'estimated'
  | 'model_predicted'
  | 'simulated'
  | 'demonstration'
  | 'citizen_reported'
  | 'unavailable';

export interface User {
  id: number;
  email: string;
  full_name: string;
  phone?: string | null;
  preferred_language: string;
  role_code: 'citizen' | 'officer' | 'authority' | 'admin';
  role_name_en: string;
  role_name_ta: string;
  department_id?: number | null;
  department_name_en?: string | null;
  department_name_ta?: string | null;
  region_id?: number | null;
  saved_locations_json?: Array<{ label: string; lat: number; lng: number }>;
  is_active: boolean;
}

export interface Region {
  id: number;
  code: string;
  name_en: string;
  name_ta: string;
  district: string;
  state: string;
  center_lat: number;
  center_lng: number;
  bbox_json?: number[] | null;
  area_sqkm?: number | null;
  population_est?: number | null;
  normal_rainfall_mm?: number | null;
  aquifer_type_en?: string;
  aquifer_type_ta?: string;
  provenance_status: ProvenanceStatus;
  provenance_source: string;
  is_pilot: boolean;
}

export interface GisFeature {
  type: 'Feature';
  geometry: {
    type: 'Point' | 'Polygon';
    coordinates: any;
  };
  properties: Record<string, any>;
}

export interface GisFeatureCollection {
  type: 'FeatureCollection';
  features: GisFeature[];
  meta: {
    total_features: number;
    region_id?: number | null;
    privacy_note: string;
  };
}

export interface AIAssessmentItem {
  id: number;
  engine_type: string;
  provider: string;
  model_name: string;
  model_version: string;
  execution_status: 'executed' | 'unavailable' | 'failed';
  possible_category?: string | null;
  confidence_score?: number | null;
  indicators: Array<Record<string, any>>;
  metrics: Record<string, any>;
  preliminary_summary_en: string;
  preliminary_summary_ta: string;
  limitations_en: string;
  limitations_ta: string;
  recommended_steps: string[];
  error_message?: string | null;
  created_at: string;
}

export interface VisionQualityIssue {
  code: string;
  severity: 'reject' | 'warning';
  message_en: string;
  message_ta: string;
  guidance_en: string;
  guidance_ta: string;
}

export interface VisionQualityResult {
  status: 'pass' | 'warning' | 'rejected';
  is_usable: boolean;
  metrics: Record<string, number>;
  issues: VisionQualityIssue[];
}

export interface VisionScanReport {
  id: number;
  scan_code: string;
  region_id?: number | null;
  region_name_en?: string | null;
  region_name_ta?: string | null;
  source_type: 'surface_water' | 'groundwater';
  capture_mode: 'camera' | 'upload';
  sample_label: string;
  container_notes: string;
  image_url: string;
  original_filename: string;
  file_size_bytes: number;
  quality_status: 'pass' | 'warning' | 'rejected';
  quality?: VisionQualityResult;
  features?: {
    rgb: Record<string, any>;
    hsv: Record<string, number>;
    lab: Record<string, number>;
    brightness_contrast: Record<string, number>;
    texture: Record<string, number>;
    particles: Record<string, any>;
    clarity: { relative_clarity_index_0_100: number; is_measured_ntu: boolean; note: string };
    surface: Record<string, any>;
    roi_note: string;
  };
  predicted_class: string | null;
  classifier_name: string;
  classifier_version: string;
  model_status: string;
  is_trained_ml_model: boolean;
  confidence_score: number | null;
  classification?: {
    predicted_class: string;
    confidence_score: number | null;
    is_trained_ml_model: boolean;
    model_status: string;
    classifier_name: string;
    classifier_version: string;
    heuristic_scores_note: string;
    class_scores_heuristic: Record<string, number>;
    observations_en: string[];
    observations_ta: string[];
    potential_concerns_en: string[];
    potential_concerns_ta: string[];
    recommended_tests_en: string[];
    recommended_tests_ta: string[];
  };
  optional_ai?: {
    provider: string;
    model_name: string;
    execution_status: string;
    summary_en: string;
    summary_ta: string;
    error_message?: string | null;
  };
  limitations_en?: string;
  limitations_ta?: string;
  opencv_version: string;
  provenance_status: string;
  relative_clarity_index?: number | null;
  created_at: string;
}

export interface ReportItem {
  id: number;
  tracking_code: string;
  region_id: number;
  region_name_en?: string;
  region_name_ta?: string;
  is_anonymous: boolean;
  category: string;
  original_language: string;
  original_description: string;
  translated_description?: string | null;
  translated_language?: string | null;
  translation_provider?: string | null;
  translation_model?: string | null;
  translation_status: string;
  translated_at?: string | null;
  lat: number;
  lng: number;
  location_label: string;
  is_sensitive_location: boolean;
  input_mode: string;
  voice_language?: string | null;
  observed_at: string;
  status: string;
  priority_level: 'low' | 'moderate' | 'high' | 'critical';
  priority_score: number;
  priority_rationale_json: Array<{ factor: string; points: number; reason_en: string }>;
  verification_notes?: string;
  field_inspection_notes?: string;
  action_taken_notes?: string;
  rejection_reason?: string;
  possible_duplicate_of_id?: number | null;
  moderation_flag?: string | null;
  provenance_status: ProvenanceStatus;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  images: Array<{ id: number; url: string; original_filename: string; file_size_bytes: number; uploaded_at: string }>;
  ai_assessments: AIAssessmentItem[];
  history: Array<{ id: number; previous_status?: string | null; new_status: string; note: string; actor_role: string; created_at: string }>;
  assignment?: {
    department_id: number;
    department_name_en: string;
    department_name_ta: string;
    officer_user_id?: number | null;
    officer_name?: string | null;
    note: string;
    assigned_at: string;
  } | null;
  contact_name?: string | null;
  contact_phone_or_email?: string | null;
}

export interface SimulationOutput {
  provenance_status: string;
  model_name: string;
  model_version: string;
  baseline_summary: Record<string, any>;
  scenario_summary: Record<string, any>;
  delta: Record<string, any>;
  timeseries: Array<Record<string, any>>;
  interventions: Array<{
    priority: string;
    title_en: string;
    title_ta: string;
    rationale_en: string;
    rationale_ta: string;
  }>;
  risk_level: 'low' | 'moderate' | 'high' | 'critical';
  assumptions: string[];
  saved_scenario_id?: number | null;
}
