# JALSETU AI — Feature Status Register

Status categories strictly follow Override H:
- **Implemented and tested**
- **Implemented but not yet fully tested**
- **Demonstration/simulated**
- **Integration pending**
- **Planned/not implemented**

| Capability | Status | Evidence / Notes |
|---|---|---|
| Software-only platform (zero compulsory hardware) | Implemented and tested | Tested in `pytest` (`test_health_and_software_only`) and API/UI walkthrough |
| FastAPI backend + 21-entity SQLAlchemy schema | Implemented and tested | Auto-creates schema & seeds cleanly; 5/5 pytest tests pass |
| PostgreSQL + PostGIS cloud deployment DDL | Implemented but not yet fully tested | `backend/schema_postgis.sql` & `docker-compose.yml` provided; local run uses SQLite |
| Anonymous citizen reporting + unguessable token tracking | Implemented and tested | SHA-256 token hash stored; bad token returns 403, valid token returns 200 |
| Registered citizen auth + PBKDF2 hashing + RBAC | Implemented and tested | Register, login, profile update, role guards verified via pytest |
| Local OpenCV deterministic image surface screening | Implemented and tested | Real HSV/Canny metrics extracted in `vision.py`; `confidence_score=null`; lab warning enforced |
| Optional Google Gemini Vision multimodal analysis | Integration pending | Wired in `vision.py`; returns honest `unavailable` state when `GEMINI_API_KEY` is unset |
| Original text preservation + optional translation adapter | Integration pending | Original Tamil/English text preserved verbatim; returns honest `unavailable` when provider unset |
| Browser Voice Reporting (Web Speech API `ta-IN` / `en-IN`) | Implemented but not yet fully tested | Graceful unsupported/denied fallbacks implemented; hardware mic testing depends on client browser |
| GIS Explorer (Leaflet + OpenStreetMap + GeoJSON layers) | Implemented and tested | Region/category/status filters, layer toggles, location picker, zero PII leak verified |
| Digital Twin monthly water-balance simulator | Implemented and tested | Mathematical response verified in `test_digital_twin_and_simulation_changes_output` |
| Pilot reservoir storage & 18-month groundwater series | Demonstration/simulated | Verified public capacities/coordinates; current storage & time series tagged `demonstration` |
| AQUIFER-X OLS linear groundwater trend analysis | Implemented and tested | Real NumPy OLS slope (`m/yr`) and seasonal monthly aggregation |
| JALSETU Community Water Security & Scarcity Index | Implemented and tested | Rule-based composite index (0–100) from DB records with transparent score breakdown |
| Water Quality module + BIS IS 10500 threshold alerts | Implemented and tested | Authority manual entry + automated exceedance checks (`ph`, `turbidity`, `TDS`, `DO`, `EC`, microbial) |
| CSV groundwater & GeoJSON point imports | Implemented and tested | Tested in `test_csv_import_and_rbac_admin`; tags rows `imported` |
| Authority complaint workflow & DB-computed analytics | Implemented and tested | Verify, reject (reason required), assign dept/officer, inspect, status history, analytics |
| Admin portal (users, staff toggle, data sources, audit logs, config) | Implemented and tested | RBAC verified (authority blocked with 403, admin allowed) |
| Complete English + Tamil localization dictionary (404 keys) | Implemented and tested | Exact 404/404 key parity verified by script; Noto Sans Tamil configured |
| Verified Wikimedia Commons environmental photos (5 assets) | Implemented and tested | Downloaded locally to `frontend/public/images/` with `credits.json` |
| Automated mobile/desktop screenshot regression suite | Planned/not implemented | Manual browser checks performed where available; full Playwright CI suite not yet added |
| Live India-WRIS / CGWB / IMD automated API connectors | Integration pending | Registry marks them `csv_import_ready` or `integrated_reference` |
| Live IoT sensor ingestion gateway | Planned/not implemented | Intentionally optional future extension; not required for core platform |
