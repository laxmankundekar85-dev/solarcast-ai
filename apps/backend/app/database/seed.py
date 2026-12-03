from datetime import datetime, timedelta, timezone
import math
import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.all_models import (
    DataSource,
    GridCommitment,
    PenaltyRule,
    PlantConfiguration,
    PlantGeneration,
    SatelliteMission,
    SolarPlant,
    User,
    UserAlert,
)


def seed_database(db: Session) -> None:
    # 1. Demo user
    if not db.query(User).filter(User.email == "mission@solarcast.ai").first():
        db.add(
            User(
                email="mission@solarcast.ai",
                full_name="Mission Control Operator",
                hashed_password=hash_password("SolarCast2026!"),
                role="admin",
            )
        )

    # 2. Solar Plants (Indian utility-scale parks — coordinates are real, telemetry is labelled SIMULATED)
    if db.query(SolarPlant).count() == 0:
        plants_data = [
            {
                "name": "Bhadla Solar Park — Block A",
                "region": "Thar Desert",
                "state": "Rajasthan",
                "latitude": 27.5397,
                "longitude": 71.9153,
                "installed_capacity_mw": 50.0,
                "available_capacity_mw": 48.5,
                "panel_technology": "Mono-PERC Bifacial",
                "panel_tilt_deg": 26.0,
                "inverter_capacity_mw": 52.0,
                "grid_substation": "Bhadla 400/220kV PGCIL",
            },
            {
                "name": "Pavagada Shakti Sthala — Block 4",
                "region": "Tumakuru Plateau",
                "state": "Karnataka",
                "latitude": 14.2738,
                "longitude": 77.4547,
                "installed_capacity_mw": 40.0,
                "available_capacity_mw": 39.0,
                "panel_technology": "TOPCon N-Type",
                "panel_tilt_deg": 15.0,
                "inverter_capacity_mw": 42.0,
                "grid_substation": "Pavagada 400kV Pooling",
            },
            {
                "name": "Charanka Solar Park — Phase II",
                "region": "Patan",
                "state": "Gujarat",
                "latitude": 23.9038,
                "longitude": 71.1981,
                "installed_capacity_mw": 30.0,
                "available_capacity_mw": 29.2,
                "panel_technology": "Polycrystalline Silicon",
                "panel_tilt_deg": 23.0,
                "inverter_capacity_mw": 31.5,
                "grid_substation": "Charanka 220kV GETCO",
            },
            {
                "name": "Rewa Ultra Mega Solar — Unit 2",
                "region": "Gurh Tehsil",
                "state": "Madhya Pradesh",
                "latitude": 24.4822,
                "longitude": 81.5594,
                "installed_capacity_mw": 45.0,
                "available_capacity_mw": 44.0,
                "panel_technology": "Mono-PERC",
                "panel_tilt_deg": 24.0,
                "inverter_capacity_mw": 46.5,
                "grid_substation": "Rewa 400kV PGCIL",
            },
        ]

        rng = np.random.default_rng(42)
        now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
        # Align to 15-min boundary
        now = now - timedelta(minutes=now.minute % 15)

        for pdata in plants_data:
            plant = SolarPlant(
                name=pdata["name"],
                region=pdata["region"],
                state=pdata["state"],
                country="India",
                latitude=pdata["latitude"],
                longitude=pdata["longitude"],
                installed_capacity_mw=pdata["installed_capacity_mw"],
                available_capacity_mw=pdata["available_capacity_mw"],
                status="ACTIVE",
                data_status="SIMULATED",
            )
            db.add(plant)
            db.flush()

            db.add(
                PlantConfiguration(
                    plant_id=plant.id,
                    panel_technology=pdata["panel_technology"],
                    panel_tilt_deg=pdata["panel_tilt_deg"],
                    panel_azimuth_deg=180.0,
                    panel_efficiency=0.212,
                    inverter_capacity_mw=pdata["inverter_capacity_mw"],
                    temp_coefficient_pct=-0.35,
                    grid_substation=pdata["grid_substation"],
                )
            )

            # Generate 7 days of 15-min SIMULATED historical generation for backtesting & ML training
            total_steps = 7 * 96
            for i in range(total_steps, 0, -1):
                ts = now - timedelta(minutes=15 * i)
                # Local solar hour approximation (IST = UTC + 5.5h)
                ist_hour = ((ts.hour + ts.minute / 60.0) + 5.5) % 24.0
                if 6.0 <= ist_hour <= 18.5:
                    solar_curve = math.sin(math.pi * (ist_hour - 6.0) / 12.5)
                    # Add realistic cloud transient dips
                    cloud_dip = 1.0 - 0.55 * max(0.0, math.sin(i * 0.17 + plant.id)) ** 3
                    noise = float(rng.normal(0.0, 0.025))
                    cf = max(0.0, min(0.95, 0.86 * solar_curve * cloud_dip + noise))
                else:
                    cf = 0.0
                power_mw = round(plant.available_capacity_mw * cf, 3)
                energy_mwh = round(power_mw * 0.25, 4)

                db.add(
                    PlantGeneration(
                        plant_id=plant.id,
                        timestamp=ts,
                        actual_power_mw=power_mw,
                        actual_energy_mwh=energy_mwh,
                        source_name="SolarCast Sample Plant Simulator",
                        data_status="SIMULATED",
                        quality_flag="VALID",
                    )
                )

                # Seed day-ahead commitment (clear-sky optimistic schedule)
                if i <= 192:
                    if 6.0 <= ist_hour <= 18.5:
                        clear_cf = 0.84 * math.sin(math.pi * (ist_hour - 6.0) / 12.5)
                    else:
                        clear_cf = 0.0
                    db.add(
                        GridCommitment(
                            plant_id=plant.id,
                            interval_start=ts,
                            interval_end=ts + timedelta(minutes=15),
                            committed_power_mw=round(plant.available_capacity_mw * clear_cf, 3),
                            revision_number=0,
                            is_locked_gate_closure=False,
                            data_status="SIMULATED",
                        )
                    )

    # 3. Satellite Missions (INSAT-3D, INSAT-3DR, INSAT-3DS)
    if db.query(SatelliteMission).count() == 0:
        mosdac_status = "LIVE" if settings.is_mosdac_configured else "UNAVAILABLE"
        missions = [
            SatelliteMission(
                mission_code="INSAT-3D",
                name="INSAT-3D Meteorological Satellite",
                operator="ISRO",
                orbit_type="Geostationary (GEO)",
                sub_satellite_lon=82.0,
                altitude_km=35786.0,
                channels=["VIS (0.55-0.75 um)", "SWIR (1.55-1.70 um)", "MIR (3.8-4.0 um)", "WV (6.5-7.1 um)", "TIR1 (10.3-11.3 um)", "TIR2 (11.5-12.5 um)"],
                temporal_resolution_min=30,
                spatial_resolution_km=1.0,
                access_status=mosdac_status,
                notes="Requires MOSDAC API credentials for live HDF5 L1B/L2 feeds. Orbital geometry shown in 3D is an educational simulation.",
            ),
            SatelliteMission(
                mission_code="INSAT-3DR",
                name="INSAT-3DR Advanced Weather Imager",
                operator="ISRO",
                orbit_type="Geostationary (GEO)",
                sub_satellite_lon=74.0,
                altitude_km=35786.0,
                channels=["VIS", "SWIR", "MIR", "WV", "TIR1", "TIR2"],
                temporal_resolution_min=15,
                spatial_resolution_km=1.0,
                access_status=mosdac_status,
                notes="Primary rapid-scan Indian Ocean sector imager. Requires MOSDAC credentials for live HDF5 retrieval.",
            ),
            SatelliteMission(
                mission_code="INSAT-3DS",
                name="INSAT-3DS Next-Gen Meteorological",
                operator="ISRO",
                orbit_type="Geostationary (GEO)",
                sub_satellite_lon=82.0,
                altitude_km=35786.0,
                channels=["VIS", "SWIR", "MIR", "WV", "TIR1", "TIR2"],
                temporal_resolution_min=15,
                spatial_resolution_km=1.0,
                access_status=mosdac_status,
                notes="Follow-on meteorological satellite launched 2024. Requires MOSDAC credentials for live data.",
            ),
        ]
        db.add_all(missions)

    # 4. Configurable Penalty Rules
    if db.query(PenaltyRule).count() == 0:
        db.add_all(
            [
                PenaltyRule(
                    name="CERC DSM Illustrative Band (10% Tolerance)",
                    jurisdiction="Central Grid (CERC Reference)",
                    tolerance_band_pct=10.0,
                    under_injection_rate_inr_mwh=3500.0,
                    over_injection_rate_inr_mwh=2800.0,
                    acp_reference_inr_mwh=4200.0,
                    gate_closure_blocks=4,
                    max_daily_revisions=16,
                    is_default=True,
                    notes="Configurable reference rule. Verify exact state SERC / PPA / CERC DSM regulation version before operational use.",
                ),
                PenaltyRule(
                    name="Strict Tightened DSM Band (5% Tolerance)",
                    jurisdiction="Configurable Strict Regime",
                    tolerance_band_pct=5.0,
                    under_injection_rate_inr_mwh=4800.0,
                    over_injection_rate_inr_mwh=3200.0,
                    acp_reference_inr_mwh=4800.0,
                    gate_closure_blocks=4,
                    max_daily_revisions=16,
                    is_default=False,
                    notes="Tightened tolerance scenario for sensitivity analysis and high-penalty PPA simulation.",
                ),
            ]
        )

    # 5. Data Sources Registry
    if db.query(DataSource).count() == 0:
        db.add_all(
            [
                DataSource(
                    name="Open-Meteo Solar & Weather API",
                    source_type="WEATHER_IRRADIANCE",
                    endpoint_url=settings.OPEN_METEO_BASE_URL,
                    status="LIVE",
                    requires_credentials=False,
                    quality_score=0.96,
                    notes="Free non-commercial 15-min & hourly GHI/DNI/DHI, cloud cover, temp, wind.",
                ),
                DataSource(
                    name="NASA GIBS WMTS",
                    source_type="SATELLITE_IMAGERY",
                    endpoint_url=settings.NASA_GIBS_WMTS_URL,
                    status="LIVE",
                    requires_credentials=False,
                    quality_score=0.95,
                    notes="Public MODIS Terra/Aqua & Himawari-8/9 infrared/visible satellite tiles.",
                ),
                DataSource(
                    name="ISRO MOSDAC (INSAT-3D/3DR/3DS)",
                    source_type="SATELLITE_HDF5",
                    endpoint_url=settings.MOSDAC_BASE_URL,
                    status="LIVE" if settings.is_mosdac_configured else "UNAVAILABLE",
                    requires_credentials=True,
                    quality_score=1.0 if settings.is_mosdac_configured else 0.0,
                    notes="Requires MOSDAC_API_TOKEN or MOSDAC_USERNAME/PASSWORD. Falls back to SIMULATED INSAT demo mode when absent.",
                ),
                DataSource(
                    name="Solar Plant SCADA / Meter CSV",
                    source_type="PLANT_GENERATION",
                    endpoint_url="/api/plants/{id}/upload-generation",
                    status="SIMULATED",
                    requires_credentials=False,
                    quality_score=0.85,
                    notes="Sample 15-minute plant generation datasets seeded as SIMULATED until real CSV/SCADA telemetry is uploaded.",
                ),
            ]
        )

    # 6. Initial Mission Alert
    if db.query(UserAlert).count() == 0:
        db.add(
            UserAlert(
                plant_id=1,
                severity="WARNING",
                category="CLOUD_APPROACH",
                title="Convective Cloud Cell Detected West of Bhadla",
                message="Simulated INSAT-3DR / Optical Flow demo tracking indicates cloud cover rising over the next 45 minutes. Review commitment optimization.",
                data_status="SIMULATED",
            )
        )

    db.commit()
