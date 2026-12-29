-- JALSETU AI — Reference PostgreSQL + PostGIS Schema (Production Deployment)
-- Local development defaults to SQLite via SQLAlchemy models (backend/app/models.py).
-- For PostgreSQL + PostGIS, enable the extension and apply this DDL or Alembic migrations.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) UNIQUE NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    name_ta VARCHAR(120) NOT NULL,
    description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) UNIQUE NOT NULL,
    name_en VARCHAR(160) NOT NULL,
    name_ta VARCHAR(200) NOT NULL,
    jurisdiction_note TEXT DEFAULT '',
    contact_email VARCHAR(160) DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS regions (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) UNIQUE NOT NULL,
    name_en VARCHAR(160) NOT NULL,
    name_ta VARCHAR(200) NOT NULL,
    district VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL DEFAULT 'Tamil Nadu',
    center_lat DOUBLE PRECISION NOT NULL,
    center_lng DOUBLE PRECISION NOT NULL,
    geom geometry(Point, 4326),
    bbox_json JSONB,
    area_sqkm DOUBLE PRECISION,
    population_est INTEGER,
    normal_rainfall_mm DOUBLE PRECISION,
    aquifer_type_en VARCHAR(200) DEFAULT '',
    aquifer_type_ta VARCHAR(240) DEFAULT '',
    provenance_status VARCHAR(40) NOT NULL DEFAULT 'verified_reference',
    provenance_source VARCHAR(240) NOT NULL,
    is_pilot BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_regions_geom ON regions USING GIST (geom);

CREATE TABLE IF NOT EXISTS reports (
    id SERIAL PRIMARY KEY,
    tracking_code VARCHAR(40) UNIQUE NOT NULL,
    region_id INTEGER NOT NULL REFERENCES regions(id),
    reporter_user_id INTEGER,
    is_anonymous BOOLEAN NOT NULL DEFAULT TRUE,
    category VARCHAR(60) NOT NULL,
    original_language VARCHAR(12) NOT NULL DEFAULT 'en',
    original_description TEXT NOT NULL,
    translated_description TEXT,
    translated_language VARCHAR(12),
    translation_provider VARCHAR(100),
    translation_model VARCHAR(120),
    translation_status VARCHAR(40) NOT NULL DEFAULT 'not_requested',
    translated_at TIMESTAMPTZ,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    geom geometry(Point, 4326),
    location_label VARCHAR(240) DEFAULT '',
    is_sensitive_location BOOLEAN NOT NULL DEFAULT FALSE,
    contact_name VARCHAR(120),
    contact_phone_or_email VARCHAR(160),
    input_mode VARCHAR(30) NOT NULL DEFAULT 'text',
    voice_language VARCHAR(20),
    observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(30) NOT NULL DEFAULT 'submitted',
    priority_level VARCHAR(20) NOT NULL DEFAULT 'moderate',
    priority_score DOUBLE PRECISION NOT NULL DEFAULT 40.0,
    priority_rationale_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    verification_notes TEXT DEFAULT '',
    field_inspection_notes TEXT DEFAULT '',
    action_taken_notes TEXT DEFAULT '',
    rejection_reason TEXT DEFAULT '',
    possible_duplicate_of_id INTEGER REFERENCES reports(id),
    moderation_flag VARCHAR(40),
    provenance_status VARCHAR(40) NOT NULL DEFAULT 'citizen_reported',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reports_geom ON reports USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_reports_status_priority ON reports (status, priority_level);

CREATE TABLE IF NOT EXISTS groundwater_observations (
    id SERIAL PRIMARY KEY,
    region_id INTEGER NOT NULL REFERENCES regions(id),
    station_code VARCHAR(60) NOT NULL,
    station_name VARCHAR(180) NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    geom geometry(Point, 4326),
    observed_date TIMESTAMPTZ NOT NULL,
    depth_to_water_m_bgl DOUBLE PRECISION NOT NULL,
    rainfall_mm DOUBLE PRECISION,
    aquifer_zone VARCHAR(120) DEFAULT '',
    provenance_status VARCHAR(40) NOT NULL DEFAULT 'demonstration',
    verification_status VARCHAR(40) NOT NULL DEFAULT 'demonstration',
    source_name VARCHAR(240) NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes TEXT DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_gw_geom ON groundwater_observations USING GIST (geom);
