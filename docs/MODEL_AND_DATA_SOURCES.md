# JALSETU AI — Computational Models, Data Sources & Image Attribution

## 1. Digital Twin Monthly Water-Balance Equations

Implemented in `backend/app/services/hydrology.py`:

- **Gross monthly rainfall volume (MCM):**
  `GrossRain(t) = Rainfall(t)[mm] × CatchmentArea[km²] × 0.001`
  (since `1 mm` over `1 km²` = `1,000 m³` = `0.001 MCM`)
- **Surface runoff inflow (MCM):**
  `Inflow(t) = GrossRain(t) × effective_runoff_coeff`
- **Groundwater recharge (MCM):**
  `Recharge(t) = GrossRain(t) × effective_recharge_coeff`
- **Surface reservoir storage (MCM):**
  `S(t+1) = clamp(S(t) + Inflow(t) - Evaporation(t) - SurfaceWithdrawal(t), 0, EffectiveMaxCapacity)`
  where an 8% ecological dead-storage reserve is protected from withdrawal.
- **Groundwater depth-to-water response (m bgl):**
  `Δh(t) = (GWExtraction(t) - Recharge(t)) / (CatchmentArea[km²] × specific_yield)`
  Positive `Δh` means deeper water table (depletion); negative `Δh` means rising water table (recovery).

### Limitations
- Lumped monthly mass-balance model — **not** a spatially distributed 3D MODFLOW simulation.
- Initial storage, monthly withdrawals, and specific yield are demonstration planning baselines.
- All outputs carry `provenance_status = "simulated"` and must not be represented as validated forecasts.

## 2. AQUIFER-X Groundwater Analysis

Implemented in `backend/app/services/intelligence.py` using NumPy ordinary least squares (`np.polyfit`) regression on stored `depth_to_water_m_bgl` vs. elapsed years:
- Slope > `+0.25 m/yr` → `depleting`
- Slope < `-0.20 m/yr` → `recovering`
- Otherwise → `stable`

Explicitly labeled as **statistical trend analysis**, not machine learning.

## 3. OpenCV Surface Image Screening

Implemented in `backend/app/services/vision.py` using `opencv-python-headless`:
- Computes HSV green-tint ratio (possible algae), HSV brown/ochre ratio (possible turbidity/sediment), dark surface ratio + specular/hue-variance check (possible oil-like sheen), bright low-saturation ratio (possible foam/glare), and Canny edge density (possible floating debris/clutter).
- Outputs `confidence_score = null` because deterministic pixel heuristics do not yield calibrated ML probabilities.
- Always attaches the mandatory laboratory-testing warning (images cannot detect bacteria, viruses, dissolved chemicals, or heavy metals).

## 4. Verified Wikimedia Commons Photographic Assets

All 5 photographs are stored in `frontend/public/images/` with metadata in `credits.json`:

1. **`chembarambakkam-aerial.jpg`** — *East Chembarambakkam Lake (Aerial)* by **Timothy A. Gonsalves** (`CC BY-SA 4.0`)
2. **`chembarambakkam-2018.jpg`** — *Chembarambakkam Lake (September 2018)* by **Rehman Abubakr** (`CC BY-SA 4.0`)
3. **`poondi-reservoir.jpg`** — *Poondi Reservoir (Sathyamoorthy Sagar)* by **Saral Shots** (`CC0 1.0`)
4. **`puzhal-lake.jpg`** — *Puzhal Lake (Red Hills)* by **பரிதிமதி (Parithimathi)** (`CC BY-SA 3.0`)
5. **`aliyar-reservoir.jpg`** — *Aliyar Dam Reservoir* by **Thangaraj Kumaravel** (`CC BY 2.0`)
