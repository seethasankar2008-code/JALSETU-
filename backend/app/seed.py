from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from .models import (
    AIAssessment,
    AnonymousTrackingCredential,
    Assignment,
    AuditLog,
    DataSource,
    Department,
    DigitalTwinModel,
    GisLocation,
    GroundwaterObservation,
    Notification,
    Region,
    Report,
    ReportStatusHistory,
    Role,
    SimulationResult,
    SimulationScenario,
    SystemConfig,
    User,
    WaterBody,
    WaterInfrastructure,
    WaterQualityMeasurement,
)
from .security import hash_password, hash_token
from .services.hydrology import simulate_scenario
from .services.intelligence import check_water_quality_exceedances, compute_report_priority


def seed_database(db: Session) -> None:
    if db.query(Role).count() > 0:
        return

    now = datetime.now(timezone.utc)

    # 1. Roles
    roles = {
        "citizen": Role(
            code="citizen",
            name_en="Citizen",
            name_ta="குடிமகன்",
            description="Submit reports, track status, view nearby public water information.",
        ),
        "officer": Role(
            code="officer",
            name_en="Field Officer",
            name_ta="கள அலுவலர்",
            description="Inspect assigned complaints, record field notes and laboratory results.",
        ),
        "authority": Role(
            code="authority",
            name_en="Government Authority",
            name_ta="அரசு அதிகாரி",
            description="Verify reports, assign departments, monitor digital twin, run simulations.",
        ),
        "admin": Role(
            code="admin",
            name_en="System Administrator",
            name_ta="அமைப்பு நிர்வாகி",
            description="Manage users, departments, regions, data sources, moderation and audit logs.",
        ),
    }
    db.add_all(roles.values())
    db.flush()

    # 2. Departments
    depts = {
        "wrd": Department(
            code="WRD-TN",
            name_en="Water Resources Department (WRD)",
            name_ta="நீர்வளத் துறை",
            jurisdiction_note="Reservoirs, tanks, bund safety, surplus channels, irrigation canals.",
            contact_email="wrd-desk@jalsetu.local",
        ),
        "cmwssb": Department(
            code="CMWSSB",
            name_en="Water Supply & Sewerage Board",
            name_ta="குடிநீர் வழங்கல் மற்றும் கழிவுநீரகற்று வாரியம்",
            jurisdiction_note="Drinking water distribution, treatment plants, leakage, sewerage complaints.",
            contact_email="supply-desk@jalsetu.local",
        ),
        "gw": Department(
            code="SGW-GW",
            name_en="Groundwater Monitoring Division",
            name_ta="நிலத்தடி நீர் கண்காணிப்புப் பிரிவு",
            jurisdiction_note="AQUIFER-X borewell logs, recharge shafts, depletion zones.",
            contact_email="groundwater-desk@jalsetu.local",
        ),
        "lab": Department(
            code="WQ-LAB",
            name_en="Water Quality Testing Laboratory",
            name_ta="நீர் தரப் பரிசோதனை ஆய்வகம்",
            jurisdiction_note="Chemical and microbial sampling under BIS IS 10500 standards.",
            contact_email="lab-desk@jalsetu.local",
        ),
    }
    db.add_all(depts.values())
    db.flush()

    # 3. Pilot Regions (verified public reference coordinates & rainfall normals)
    reg_primary = Region(
        code="TN-CTK-CORRIDOR",
        name_en="Chembarambakkam – Adyar & Kosasthalaiyar Pilot Corridor",
        name_ta="செம்பரம்பாக்கம் – அடையாறு மற்றும் கொசஸ்தலையாறு முன்னோட்டப் பகுதி",
        district="Tiruvallur / Kancheepuram / Chennai",
        state="Tamil Nadu",
        center_lat=13.105,
        center_lng=80.045,
        bbox_json=[12.92, 79.78, 13.30, 80.28],
        area_sqkm=860.0,
        population_est=950000,
        normal_rainfall_mm=1195.0,
        aquifer_type_en="Alluvial & weathered crystalline hard-rock aquifer (CGWB reference)",
        aquifer_type_ta="வண்டல் மற்றும் சிதைந்த கடினப் பாறை நிலத்தடி நீர்ப் படுகை (CGWB குறிப்பு)",
        provenance_status="verified_reference",
        provenance_source="IMD Normal Annual Rainfall (Tiruvallur 1,152 mm / Kancheepuram 1,159 mm / Chennai ~1,275 mm) & Wikipedia/WRD Basin Ref",
        is_pilot=True,
    )
    reg_poondi = Region(
        code="TN-TRV-POONDI",
        name_en="Poondi – Kosasthalaiyar Upper Sub-Basin",
        name_ta="பூண்டி – கொசஸ்தலையாறு மேல் துணைப் படுகை",
        district="Tiruvallur",
        state="Tamil Nadu",
        center_lat=13.185,
        center_lng=79.885,
        bbox_json=[13.10, 79.78, 13.28, 80.02],
        area_sqkm=410.0,
        population_est=240000,
        normal_rainfall_mm=1153.0,
        aquifer_type_en="Alluvial river-bed & shallow unconfined aquifer (CGWB reference)",
        aquifer_type_ta="ஆற்றுப்படுகை வண்டல் மற்றும் மேலோட்டமான நிலத்தடி நீர்ப் படுகை (CGWB குறிப்பு)",
        provenance_status="verified_reference",
        provenance_source="IMD Tiruvallur Normal Rainfall (1,152–1,153 mm) & WRD Reference",
        is_pilot=False,
    )
    db.add_all([reg_primary, reg_poondi])
    db.flush()

    # 4. Users (demo accounts clearly documented on Login page)
    users = {
        "admin": User(
            email="admin@jalsetu.local",
            full_name="Anitha Subramanian",
            phone="+91-00000-00001",
            password_hash=hash_password("JalsetuAdmin!2026"),
            preferred_language="en",
            role_id=roles["admin"].id,
            department_id=depts["wrd"].id,
            region_id=reg_primary.id,
        ),
        "authority": User(
            email="authority@jalsetu.local",
            full_name="Karthikeyan Natarajan",
            phone="+91-00000-00002",
            password_hash=hash_password("JalsetuAuth!2026"),
            preferred_language="en",
            role_id=roles["authority"].id,
            department_id=depts["wrd"].id,
            region_id=reg_primary.id,
        ),
        "officer": User(
            email="officer@jalsetu.local",
            full_name="Meenakshi Sundaram",
            phone="+91-00000-00003",
            password_hash=hash_password("JalsetuOfficer!2026"),
            preferred_language="ta",
            role_id=roles["officer"].id,
            department_id=depts["cmwssb"].id,
            region_id=reg_primary.id,
        ),
        "citizen": User(
            email="citizen@jalsetu.local",
            full_name="Senthil Kumar",
            phone="+91-00000-00004",
            password_hash=hash_password("JalsetuCitizen!2026"),
            preferred_language="ta",
            role_id=roles["citizen"].id,
            region_id=reg_primary.id,
            saved_locations_json=[
                {"label": "Chembarambakkam Bund", "lat": 13.0116, "lng": 80.0606},
                {"label": "Puzhal Reservoir View", "lat": 13.1667, "lng": 80.1715},
            ],
        ),
    }
    db.add_all(users.values())
    db.flush()

    # 5. Verified Reference Reservoirs (REAL WRD/CMWSSB capacities & coordinates; storage marked demonstration)
    water_bodies = [
        WaterBody(
            region_id=reg_primary.id,
            code="WB-CHEMBARAMBAKKAM",
            name_en="Chembarambakkam Lake",
            name_ta="செம்பரம்பாக்கம் ஏரி",
            body_type="reservoir",
            river_basin="Adyar River Origin",
            lat=13.01158,
            lng=80.06063,
            full_capacity_mcft=3645.0,
            current_storage_mcft=2180.0,
            surface_area_sqkm=25.51,
            ftl_ft=85.40,
            managing_authority="WRD Tamil Nadu / CMWSSB",
            storage_status="demonstration",
            capacity_provenance="verified_reference",
            source_name="Capacity/coords: WRD & Wikipedia ref; current storage figure: Demonstration Pilot Dataset",
            observed_at=now - timedelta(days=2),
            polygon_geojson={
                "type": "Polygon",
                "coordinates": [[[80.036, 13.025], [80.082, 13.028], [80.090, 13.005], [80.068, 12.990], [80.038, 12.998], [80.036, 13.025]]],
            },
            notes_en="Primary rain-fed drinking water reservoir originating the Adyar River. Full capacity 3,645 mcft (~103.2 MCM).",
            notes_ta="அடையாறு ஆற்றின் தொடக்கப் புள்ளியாக உள்ள முக்கிய மழைநீர் குடிநீர் நீர்த்தேக்கம். முழுக் கொள்ளளவு 3,645 மில்லியன் கன அடி.",
        ),
        WaterBody(
            region_id=reg_primary.id,
            code="WB-PUZHAL",
            name_en="Puzhal Reservoir (Red Hills Lake)",
            name_ta="புழல் நீர்த்தேக்கம் (ரெட் ஹில்ஸ் ஏரி)",
            body_type="reservoir",
            river_basin="Chennai / Kosasthalaiyar Basin",
            lat=13.16667,
            lng=80.17153,
            full_capacity_mcft=3300.0,
            current_storage_mcft=1840.0,
            surface_area_sqkm=18.2,
            ftl_ft=50.20,
            managing_authority="WRD Tamil Nadu / CMWSSB",
            storage_status="demonstration",
            capacity_provenance="verified_reference",
            source_name="Capacity/coords: WRD & Wikipedia ref; current storage figure: Demonstration Pilot Dataset",
            observed_at=now - timedelta(days=2),
            polygon_geojson={
                "type": "Polygon",
                "coordinates": [[[80.148, 13.180], [80.194, 13.182], [80.198, 13.156], [80.172, 13.148], [80.146, 13.158], [80.148, 13.180]]],
            },
            notes_en="Major northern drinking water reservoir supplying treatment facilities. Full capacity 3,300 mcft (~93.4 MCM).",
            notes_ta="வட சென்னை சுத்திகரிப்பு நிலையங்களுக்கு நீர் வழங்கும் முக்கிய நீர்த்தேக்கம். முழுக் கொள்ளளவு 3,300 மில்லியன் கன அடி.",
        ),
        WaterBody(
            region_id=reg_primary.id,
            code="WB-CHOLAVARAM",
            name_en="Cholavaram Reservoir (Sholavaram Lake)",
            name_ta="சோழவரம் நீர்த்தேக்கம்",
            body_type="reservoir",
            river_basin="Chennai Basin",
            lat=13.22757,
            lng=80.15024,
            full_capacity_mcft=1081.0,
            current_storage_mcft=465.0,
            surface_area_sqkm=5.7,
            managing_authority="WRD Tamil Nadu / CMWSSB",
            storage_status="demonstration",
            capacity_provenance="verified_reference",
            source_name="Capacity/coords: WRD & Wikipedia ref; current storage figure: Demonstration Pilot Dataset",
            observed_at=now - timedelta(days=2),
            notes_en="Feeder reservoir north of Puzhal Lake. Full capacity 1,081 mcft (~30.6 MCM).",
            notes_ta="புழல் ஏரிக்கு வடக்கே அமைந்துள்ள துணை நீர்த்தேக்கம். முழுக் கொள்ளளவு 1,081 மில்லியன் கன அடி.",
        ),
        WaterBody(
            region_id=reg_poondi.id,
            code="WB-POONDI",
            name_en="Poondi Reservoir (Sathyamoorthy Sagar)",
            name_ta="பூண்டி நீர்த்தேக்கம் (சத்தியமூர்த்தி சாகர்)",
            body_type="reservoir",
            river_basin="Kosasthalaiyar River",
            lat=13.1850,
            lng=79.8600,
            full_capacity_mcft=3231.0,
            current_storage_mcft=1620.0,
            surface_area_sqkm=32.6,
            managing_authority="WRD Tamil Nadu / CMWSSB",
            storage_status="demonstration",
            capacity_provenance="verified_reference",
            source_name="Capacity/coords: WRD & Wikipedia ref; current storage figure: Demonstration Pilot Dataset",
            observed_at=now - timedelta(days=2),
            notes_en="Built across the Kosasthalaiyar River in Tiruvallur district. Full capacity 3,231 mcft (~91.5 MCM).",
            notes_ta="திருவள்ளூர் மாவட்டத்தில் கொசஸ்தலையாற்றின் குறுக்கே கட்டப்பட்ட நீர்த்தேக்கம். முழுக் கொள்ளளவு 3,231 மில்லியன் கன அடி.",
        ),
    ]
    # Also attach Poondi summary copy link? Keep clean: Poondi lives in reg_poondi, queries can fetch all regions.
    db.add_all(water_bodies)
    db.flush()

    # 6. GIS reference & demonstration zones/recharge sites
    gis_points = [
        GisLocation(
            region_id=reg_primary.id,
            name_en="Adyar Upper Catchment Scarcity Watch Zone",
            name_ta="அடையாறு மேல் நீர்ப்பிடிப்பு பற்றாக்குறை கண்காணிப்புப் பகுதி",
            location_type="risk_zone",
            lat=13.028,
            lng=80.125,
            risk_level="high",
            provenance_status="demonstration",
            source_name="Pilot Demonstration GIS Layer",
            metadata_json={"radius_m": 2200, "note": "Schematic peri-urban stress zone for pilot walkthrough."},
        ),
        GisLocation(
            region_id=reg_primary.id,
            name_en="Proposed Recharge Trench Cluster (Demonstration)",
            name_ta="பரிந்துரைக்கப்பட்ட நிலத்தடி நீர் செறிவூட்டல் அகழி (மாதிரி)",
            location_type="recharge_site",
            lat=13.082,
            lng=80.025,
            risk_level="low",
            provenance_status="demonstration",
            source_name="Pilot Demonstration GIS Layer",
            metadata_json={"type": "infiltration_trench", "note": "Illustrative conservation siting."},
        ),
        GisLocation(
            region_id=reg_primary.id,
            name_en="Northern Corridor Depletion Watch Zone",
            name_ta="வடக்கு இடைவெளி நிலத்தடி நீர் குறைவு கண்காணிப்புப் பகுதி",
            location_type="risk_zone",
            lat=13.195,
            lng=80.112,
            risk_level="moderate",
            provenance_status="demonstration",
            source_name="Pilot Demonstration GIS Layer",
            metadata_json={"radius_m": 1800, "note": "Schematic groundwater-stress polygon."},
        ),
        GisLocation(
            region_id=reg_poondi.id,
            name_en="Kosasthalaiyar Riverbed Recharge Pocket",
            name_ta="கொசஸ்தலையாற்றுப்படுகை நீர் செறிவூட்டல் பகுதி",
            location_type="recharge_site",
            lat=13.175,
            lng=79.920,
            risk_level="low",
            provenance_status="demonstration",
            source_name="Pilot Demonstration GIS Layer",
            metadata_json={"type": "alluvial_recharge"},
        ),
    ]
    db.add_all(gis_points)

    # 7. Water Infrastructure (demonstration inventory, no fake live sensor telemetry)
    infra = [
        WaterInfrastructure(
            region_id=reg_primary.id,
            name_en="Chembarambakkam Water Treatment Node (Ref)",
            name_ta="செம்பரம்பாக்கம் குடிநீர் சுத்திகரிப்பு மையம் (குறிப்பு)",
            infra_type="treatment_plant",
            lat=13.016,
            lng=80.088,
            capacity_note="530 MLD nominal design (public reference)",
            operational_status="unverified",
            provenance_status="verified_reference",
            source_name="CMWSSB public facility overview",
        ),
        WaterInfrastructure(
            region_id=reg_primary.id,
            name_en="Puzhal Supply Pumping Node (Demo)",
            name_ta="புழல் நீர் உந்து நிலையம் (மாதிரி)",
            infra_type="pumping_station",
            lat=13.152,
            lng=80.185,
            capacity_note="Demonstration asset record",
            operational_status="unverified",
            provenance_status="demonstration",
            source_name="Pilot Demonstration Inventory",
        ),
        WaterInfrastructure(
            region_id=reg_primary.id,
            name_en="Community Overhead Storage Tank — Sector West (Demo)",
            name_ta="மேல்நிலை நீர்த்தேக்கத் தொட்டி — மேற்குப் பிரிவு (மாதிரி)",
            infra_type="overhead_tank",
            lat=13.065,
            lng=80.008,
            capacity_note="1.2 ML (demonstration)",
            operational_status="maintenance",
            provenance_status="demonstration",
            source_name="Pilot Demonstration Inventory",
        ),
    ]
    db.add_all(infra)

    # 8. Data Sources Registry (honest integration states)
    data_sources = [
        DataSource(
            code="SRC-WRD-REF",
            name="WRD Tamil Nadu & CMWSSB Reservoir Capacities",
            provider="Water Resources Dept. / Public Reference",
            source_type="government_reference",
            integration_status="integrated_reference",
            url="https://cmwssb.tn.gov.in/",
            license_info="Public reference information",
            update_frequency="Static baseline (live scraping not active)",
            geographic_coverage="Chennai / Tiruvallur / Kancheepuram",
            quality_notes="Used strictly for verified coordinates and full reservoir capacities. Current storage entries are demonstration placeholders.",
            last_ingested_at=now,
        ),
        DataSource(
            code="SRC-IMD-NORM",
            name="IMD District Normal Annual Rainfall",
            provider="India Meteorological Department (IMD)",
            source_type="government_reference",
            integration_status="integrated_reference",
            url="https://mausam.imd.gov.in/",
            license_info="Government open reference",
            update_frequency="Climatological normal",
            geographic_coverage="Tiruvallur, Kancheepuram, Chennai",
            quality_notes="Baseline annual rainfall normals used by the Digital Twin water-balance engine.",
            last_ingested_at=now,
        ),
        DataSource(
            code="SRC-CGWB",
            name="CGWB Groundwater & India-WRIS Portal",
            provider="Central Ground Water Board / India-WRIS",
            source_type="government_reference",
            integration_status="csv_import_ready",
            url="https://indiawris.gov.in/",
            license_info="Open government portal (registration/terms apply)",
            update_frequency="Manual CSV/GeoJSON import ready",
            geographic_coverage="Pan-India / Tamil Nadu blocks",
            quality_notes="No live API key connected. Authorized users can upload genuine CSV/GeoJSON observation datasets.",
        ),
        DataSource(
            code="SRC-OSM",
            name="OpenStreetMap Base Cartography",
            provider="OpenStreetMap Contributors",
            source_type="open_gis",
            integration_status="integrated_reference",
            url="https://www.openstreetmap.org/",
            license_info="ODbL",
            update_frequency="Continuous tile service",
            geographic_coverage="Global",
            quality_notes="Interactive Leaflet base map tiles. Requires client internet access for map tiles.",
            last_ingested_at=now,
        ),
        DataSource(
            code="SRC-DEMO-PILOT",
            name="JALSETU Pilot Demonstration Dataset",
            provider="Internal Synthetic Demo Generator",
            source_type="demonstration",
            integration_status="demonstration_only",
            license_info="Demonstration only — not measured observations",
            update_frequency="Seeded at initialization",
            geographic_coverage="Pilot corridor",
            quality_notes="Provides illustrative time-series groundwater, water quality, and report entries visibly tagged 'demonstration'.",
            last_ingested_at=now,
        ),
        DataSource(
            code="SRC-IOT-OPT",
            name="Optional External Sensor Telemetry Feed",
            provider="None connected (Software-only mode)",
            source_type="sensor_optional",
            integration_status="integration_pending",
            license_info="Optional future extension",
            update_frequency="Not active",
            geographic_coverage="None",
            quality_notes="JALSETU AI requires ZERO physical hardware. Real sensor CSV files may be imported manually if supplied later.",
        ),
    ]
    db.add_all(data_sources)

    # 9. Groundwater Observations (18 months demonstration time series across 4 pilot stations)
    gw_stations = [
        ("GW-DEMO-01", "Chembarambakkam Perimeter Piezometer (Demo)", 13.004, 80.042, "Alluvial Sand/Silt", 8.2, 0.08),
        ("GW-DEMO-02", "Poonamallee Corridor Well (Demo)", 13.049, 80.095, "Weathered Gneiss", 13.8, 0.14),
        ("GW-DEMO-03", "Red Hills South Monitoring Point (Demo)", 13.138, 80.178, "Alluvial Clay/Sand", 10.6, 0.11),
        ("GW-DEMO-04", "Cholavaram Feeder Zone Well (Demo)", 13.214, 80.132, "Hard Rock / Shallow Alluvium", 11.4, 0.06),
    ]
    # Seasonal depth variation (shallower after NE monsoon Nov-Jan, deeper May-Aug)
    seasonal_rain_mm = [28, 12, 16, 25, 58, 65, 98, 126, 122, 238, 265, 134]
    seasonal_depth_offset = [-1.4, -1.1, -0.5, 0.2, 1.1, 1.8, 1.6, 1.2, 0.5, -0.3, -1.2, -1.6]
    gw_obs = []
    for st_code, st_name, lat, lng, aq, base_depth, monthly_trend in gw_stations:
        for i in range(18):
            dt = (now - timedelta(days=30 * (17 - i))).replace(day=15, hour=9, minute=0, second=0, microsecond=0)
            m_idx = dt.month - 1
            depth = max(2.2, round(base_depth + i * monthly_trend + seasonal_depth_offset[m_idx], 2))
            rain = float(seasonal_rain_mm[m_idx])
            gw_obs.append(
                GroundwaterObservation(
                    region_id=reg_primary.id,
                    station_code=st_code,
                    station_name=st_name,
                    lat=lat,
                    lng=lng,
                    observed_date=dt,
                    depth_to_water_m_bgl=depth,
                    rainfall_mm=rain,
                    aquifer_zone=aq,
                    provenance_status="demonstration",
                    verification_status="demonstration",
                    source_name="Demonstration Pilot Time Series (not CGWB live measurement)",
                    notes="Illustrative monthly value showing NE monsoon recharge and dry-season depletion pattern.",
                )
            )
    # Two Poondi demo points
    for i in range(6):
        dt = (now - timedelta(days=30 * (5 - i))).replace(day=15, hour=9, minute=0, second=0, microsecond=0)
        gw_obs.append(
            GroundwaterObservation(
                region_id=reg_poondi.id,
                station_code="GW-DEMO-P1",
                station_name="Poondi Riverbank Monitoring Well (Demo)",
                lat=13.178,
                lng=79.874,
                observed_date=dt,
                depth_to_water_m_bgl=round(7.4 + seasonal_depth_offset[dt.month - 1] * 0.8 + i * 0.05, 2),
                rainfall_mm=float(seasonal_rain_mm[dt.month - 1]),
                aquifer_zone="Alluvial River Bed",
                provenance_status="demonstration",
                verification_status="demonstration",
                source_name="Demonstration Pilot Time Series",
            )
        )
    db.add_all(gw_obs)

    # 10. Water Quality Measurements (demonstration records with BIS IS 10500 threshold evaluation)
    wq_seed = [
        dict(
            region_id=reg_primary.id,
            station_name="Chembarambakkam Intake Point (Demo)",
            lat=13.015, lng=80.072,
            observed_at=now - timedelta(days=5),
            ph=7.4, turbidity_ntu=3.2, tds_mg_l=420, dissolved_oxygen_mg_l=6.4,
            electrical_conductivity_us_cm=640, microbial_status="absent",
            lab_reference="DEMO-LAB-2026-01",
            source_name="Demonstration Lab Record (not official test)",
        ),
        dict(
            region_id=reg_primary.id,
            station_name="Adyar Upper Drain Confluence (Demo)",
            lat=13.025, lng=80.132,
            observed_at=now - timedelta(days=3),
            ph=6.2, turbidity_ntu=14.6, tds_mg_l=1280, dissolved_oxygen_mg_l=3.1,
            electrical_conductivity_us_cm=1980, microbial_status="detected_coliform",
            lab_reference="DEMO-LAB-2026-02",
            source_name="Demonstration Lab Record (not official test)",
        ),
        dict(
            region_id=reg_primary.id,
            station_name="Puzhal South Supply Line (Demo)",
            lat=13.151, lng=80.168,
            observed_at=now - timedelta(days=8),
            ph=7.8, turbidity_ntu=1.9, tds_mg_l=560, dissolved_oxygen_mg_l=6.1,
            electrical_conductivity_us_cm=850, microbial_status="absent",
            lab_reference="DEMO-LAB-2026-03",
            source_name="Demonstration Lab Record (not official test)",
        ),
        dict(
            region_id=reg_poondi.id,
            station_name="Poondi Outflow Channel (Demo)",
            lat=13.189, lng=79.892,
            observed_at=now - timedelta(days=6),
            ph=7.3, turbidity_ntu=2.6, tds_mg_l=390, dissolved_oxygen_mg_l=6.8,
            electrical_conductivity_us_cm=610, microbial_status="not_tested",
            lab_reference="DEMO-LAB-2026-04",
            source_name="Demonstration Lab Record (not official test)",
        ),
    ]
    for rec in wq_seed:
        exc = check_water_quality_exceedances(rec)
        db.add(WaterQualityMeasurement(
            **rec,
            exceedances_json=exc,
            provenance_status="demonstration",
            verification_status="demonstration",
        ))

    # 11. Digital Twin Models
    twin_primary = DigitalTwinModel(
        region_id=reg_primary.id,
        model_name="JALSETU Lumped Monthly Water-Balance Twin",
        model_version="1.0-water-balance",
        baseline_storage_mcm=126.9,   # sum demo current (2180+1840+465)*0.0283168
        max_storage_mcm=227.3,        # sum verified capacity (3645+3300+1081)*0.0283168
        baseline_rainfall_mm_yr=1195.0,
        catchment_area_sqkm=860.0,
        runoff_coeff=0.22,
        recharge_coeff=0.14,
        evap_loss_rate_monthly=0.028,
        baseline_demand_mcm_mo=19.5,
        gw_extraction_mcm_mo=11.4,
        baseline_gw_depth_m=11.2,
        specific_yield=0.032,
        assumptions_json=[
            "Uses a lumped monthly mass-balance equation (not a 3D finite-element MODFLOW model).",
            "Reservoir full capacities reflect public WRD/CMWSSB figures; initial storage & demand rates are demonstration estimates.",
            "Monthly rainfall shares follow the historical North Coastal Tamil Nadu NE/SW monsoon climatology (~53% in Oct–Dec).",
            "1 mm of rainfall over 1 km² equals 0.001 MCM gross volume before runoff and recharge coefficients.",
            "Positive groundwater depth change (+m) indicates deepening/depletion; negative (-m) indicates recovery.",
            "Outputs are strictly SIMULATED planning estimates, not validated forecasts or live telemetry.",
        ],
    )
    twin_poondi = DigitalTwinModel(
        region_id=reg_poondi.id,
        model_name="Poondi Upper Sub-Basin Water-Balance Twin",
        model_version="1.0-water-balance",
        baseline_storage_mcm=45.9,
        max_storage_mcm=91.5,
        baseline_rainfall_mm_yr=1153.0,
        catchment_area_sqkm=410.0,
        runoff_coeff=0.20,
        recharge_coeff=0.16,
        evap_loss_rate_monthly=0.026,
        baseline_demand_mcm_mo=7.2,
        gw_extraction_mcm_mo=5.1,
        baseline_gw_depth_m=8.0,
        specific_yield=0.038,
        assumptions_json=[
            "Lumped monthly water-balance approximation for Poondi upper sub-basin.",
            "Reservoir capacity (3,231 mcft ≈ 91.5 MCM) is verified reference; monthly withdrawal is demonstration.",
            "Simulated results must be cross-checked with WRD hydrological records before policy action.",
        ],
    )
    db.add_all([twin_primary, twin_poondi])
    db.flush()

    # Precompute one saved baseline drought scenario for demo history
    drought_params = {
        "horizon_months": 12,
        "rainfall_change_pct": -25.0,
        "demand_change_pct": 10.0,
        "gw_extraction_change_pct": 12.0,
        "recharge_intervention_pct": 0.0,
        "lake_restoration_pct": 0.0,
        "conservation_savings_pct": 0.0,
        "population_growth_pct": 4.0,
    }
    sim_out = simulate_scenario(twin_primary, drought_params)
    sc = SimulationScenario(
        region_id=reg_primary.id,
        twin_model_id=twin_primary.id,
        created_by_user_id=users["authority"].id,
        scenario_name="Deficient NE Monsoon Stress Test (Demo)",
        scenario_preset="drought",
        parameters_json=drought_params,
        horizon_months=12,
        provenance_status="simulated",
    )
    db.add(sc)
    db.flush()
    db.add(SimulationResult(
        scenario_id=sc.id,
        summary_json=sim_out["scenario_summary"],
        timeseries_json=sim_out["timeseries"],
        interventions_json=sim_out["interventions"],
        risk_level=sim_out["risk_level"],
    ))

    # 12. Demonstration Reports (showing authentic workflow states + Tamil original text preserved!)
    demo_reports = [
        dict(
            tracking_code="JLS-2026-100101",
            tracking_token="DEMO-TOKEN-100101-SURFACE",
            region_id=reg_primary.id,
            reporter_user_id=None,
            is_anonymous=True,
            category="pollution",
            original_language="en",
            original_description="Visible greenish algal scum and dark discharge observed along the feeder drain east of Chembarambakkam outlet channel.",
            lat=13.021, lng=80.098,
            location_label="Feeder Channel East of Chembarambakkam (Demo)",
            status="under_review",
            days_ago=3,
            has_lab_exceedance=True,
        ),
        dict(
            tracking_code="JLS-2026-100102",
            tracking_token="DEMO-TOKEN-100102-TAMIL",
            region_id=reg_primary.id,
            reporter_user_id=users["citizen"].id,
            is_anonymous=False,
            category="drinking_supply",
            original_language="ta",
            original_description="எங்கள் பகுதியில் கடந்த மூன்று நாட்களாகக் குடிநீர் கலங்கலாகவும் குறைந்த அழுத்தத்திலும் வருகிறது. இதனைச் சரிபார்த்து நடவடிக்கை எடுக்கவும்.",
            lat=13.058, lng=80.044,
            location_label="Thirumazhisai Main Road Ward (Demo)",
            status="assigned",
            days_ago=2,
            assign_dept="cmwssb",
        ),
        dict(
            tracking_code="JLS-2026-100103",
            tracking_token="DEMO-TOKEN-100103-LEAK",
            region_id=reg_primary.id,
            reporter_user_id=None,
            is_anonymous=True,
            category="leakage",
            original_language="en",
            original_description="Continuous water leakage from a cracked roadside distribution joint near the Puzhal bus corridor.",
            lat=13.156, lng=80.191,
            location_label="Puzhal Supply Corridor (Demo)",
            status="in_progress",
            days_ago=4,
            assign_dept="cmwssb",
        ),
        dict(
            tracking_code="JLS-2026-100104",
            tracking_token="DEMO-TOKEN-100104-GW",
            region_id=reg_primary.id,
            reporter_user_id=None,
            is_anonymous=True,
            category="groundwater",
            original_language="en",
            original_description="Community hand-pump yield dropped noticeably compared to last summer; nearby borewells running deeper.",
            lat=13.046, lng=80.092,
            location_label="Poonamallee Outer Sector (Demo)",
            status="verified",
            days_ago=5,
            assign_dept="gw",
        ),
        dict(
            tracking_code="JLS-2026-100105",
            tracking_token="DEMO-TOKEN-100105-RES",
            region_id=reg_poondi.id,
            reporter_user_id=None,
            is_anonymous=True,
            category="damaged_infra",
            original_language="ta",
            original_description="கால்வாய் தடுப்புச் சுவரில் சிறிய உடைப்பு ஏற்பட்டு நீர் வீணாகிறது. சரிசெய்ய வேண்டுகிறோம்.",
            lat=13.182, lng=79.882,
            location_label="Poondi Distributary Canal (Demo)",
            status="resolved",
            days_ago=11,
            assign_dept="wrd",
        ),
    ]

    for dr in demo_reports:
        created = now - timedelta(days=dr["days_ago"])
        p_score, p_level, rationale = compute_report_priority(
            category=dr["category"],
            nearby_report_count=1 if dr["category"] in {"pollution", "groundwater"} else 0,
            age_hours=dr["days_ago"] * 24,
            has_photo=False,
            cv_indicator_count=0,
            region_scarcity_risk="high" if dr["region_id"] == reg_primary.id else "moderate",
            has_lab_exceedance=bool(dr.get("has_lab_exceedance")),
        )
        rpt = Report(
            tracking_code=dr["tracking_code"],
            region_id=dr["region_id"],
            reporter_user_id=dr["reporter_user_id"],
            is_anonymous=dr["is_anonymous"],
            category=dr["category"],
            original_language=dr["original_language"],
            original_description=dr["original_description"],
            translation_status="unavailable",
            lat=dr["lat"],
            lng=dr["lng"],
            location_label=dr["location_label"],
            status=dr["status"],
            priority_level=p_level,
            priority_score=p_score,
            priority_rationale_json=rationale,
            provenance_status="demonstration",
            created_at=created,
            updated_at=now - timedelta(hours=6),
            resolved_at=now - timedelta(days=2) if dr["status"] == "resolved" else None,
            action_taken_notes="Canal bank reinforcement completed and verified by field engineer." if dr["status"] == "resolved" else "",
        )
        db.add(rpt)
        db.flush()

        db.add(AnonymousTrackingCredential(report_id=rpt.id, token_hash=hash_token(dr["tracking_token"])))
        db.add(ReportStatusHistory(
            report_id=rpt.id,
            previous_status=None,
            new_status="submitted",
            note="Demonstration report seeded for pilot workflow inspection.",
            actor_role="citizen",
            created_at=created,
        ))
        if dr["status"] != "submitted":
            db.add(ReportStatusHistory(
                report_id=rpt.id,
                previous_status="submitted",
                new_status=dr["status"],
                note="Status transitioned during pilot walkthrough seed.",
                actor_user_id=users["authority"].id,
                actor_role="authority",
                created_at=created + timedelta(hours=18),
            ))
        if dr.get("assign_dept"):
            db.add(Assignment(
                report_id=rpt.id,
                department_id=depts[dr["assign_dept"]].id,
                officer_user_id=users["officer"].id if dr["assign_dept"] == "cmwssb" else None,
                assigned_by_user_id=users["authority"].id,
                note="Assigned for field verification.",
            ))
        db.add(AIAssessment(
            report_id=rpt.id,
            engine_type="rule_based_priority",
            provider="JALSETU Deterministic Triage Engine",
            model_name="Rule-Based Risk Scorer",
            model_version="1.0",
            execution_status="executed",
            possible_category=dr["category"],
            confidence_score=None,
            indicators_json=[{"code": f["factor"], "label_en": f["reason_en"], "points": f["points"]} for f in rationale],
            metrics_json={"priority_score": p_score, "priority_level": p_level},
            preliminary_summary_en=f"Rule-based priority score {p_score}/100 ({p_level}). Requires human review.",
            preliminary_summary_ta=f"விதி-அடிப்படையிலான முன்னுரிமை மதிப்பெண் {p_score}/100 ({p_level}). மனித ஆய்வு அவசியம்.",
            limitations_en="Deterministic rule-based triage only; not machine learning and cannot replace field inspection.",
            limitations_ta="விதி-அடிப்படையிலான மதிப்பீடு மட்டுமே; இயந்திரக் கற்றல் அல்ல; கள ஆய்வுக்கு மாற்றாகாது.",
            recommended_steps_json=["Verify on site before taking public-health action."],
        ))

    # 13. Notifications
    db.add_all([
        Notification(
            user_id=users["citizen"].id,
            title_en="Report Assigned to Department",
            title_ta="புகார் துறைக்கு ஒதுக்கப்பட்டது",
            message_en="Your demonstration report JLS-2026-100102 has been assigned to Water Supply & Sewerage Board.",
            message_ta="உங்களது மாதிரிப் புகார் JLS-2026-100102 குடிநீர் வழங்கல் வாரியத்திற்கு ஒதுக்கப்பட்டுள்ளது.",
            severity="info",
        ),
        Notification(
            user_id=users["authority"].id,
            title_en="High-Priority Demonstration Report Pending",
            title_ta="அதிக முன்னுரிமை மாதிரிப் புகார் நிலுவையில் உள்ளது",
            message_en="JLS-2026-100101 near Chembarambakkam feeder channel is awaiting verification.",
            message_ta="செம்பரம்பாக்கம் வரத்துக் கால்வாய் அருகிலுள்ள JLS-2026-100101 சரிபார்ப்பிற்காகக் காத்திருக்கிறது.",
            severity="warning",
        ),
    ])

    # 14. System Config
    db.add_all([
        SystemConfig(
            key="software_only_mode",
            value_json={"enabled": True, "hardware_required": False},
            description="Platform runs completely without physical IoT sensors or field hardware.",
        ),
        SystemConfig(
            key="mask_sensitive_public_coords",
            value_json={"enabled": True, "decimal_places": 2},
            description="Rounds public coordinates for reports marked sensitive.",
        ),
        SystemConfig(
            key="pilot_region_code",
            value_json="TN-CTK-CORRIDOR",
            description="Default pilot corridor loaded on GIS and Digital Twin pages.",
        ),
    ])

    db.add(AuditLog(
        actor_email="system",
        action="seed_initialized",
        entity_type="database",
        entity_id="initial",
        details_json={"regions": 2, "water_bodies": 4, "gw_observations": len(gw_obs), "reports": len(demo_reports)},
    ))

    db.commit()
