import csv
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings


def generate_csv_report(
    filename_stem: str,
    plant: Dict[str, Any],
    forecast_intervals: List[Dict[str, Any]],
    optimization_intervals: List[Dict[str, Any]],
) -> Path:
    out_path = Path(settings.REPORTS_DIR) / f"{filename_stem}.csv"
    with open(out_path, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["SolarCast AI — Forecast & Financial Optimization Report"])
        writer.writerow(["Plant", plant["name"], "State", plant["state"], "AvC (MW)", plant["available_capacity_mw"], "Data Status", plant["data_status"]])
        writer.writerow([])
        writer.writerow([
            "Interval", "Start UTC", "Predicted Power (MW)", "Predicted Energy (MWh)",
            "Lower P10 (MW)", "Upper P90 (MW)", "Cloud Cover (%)",
            "Original Commitment (MW)", "Recommended Commitment (MW)",
            "Original Exp Penalty (INR)", "Optimized Exp Penalty (INR)", "Revision Allowed",
        ])
        for idx, iv in enumerate(forecast_intervals):
            opt = optimization_intervals[idx] if idx < len(optimization_intervals) else {}
            writer.writerow([
                iv["interval_index"],
                iv["interval_start"],
                iv["predicted_power_mw"],
                iv["predicted_energy_mwh"],
                iv["lower_bound_mw"],
                iv["upper_bound_mw"],
                iv["expected_cloud_cover_pct"],
                opt.get("original_commitment_mw", ""),
                opt.get("recommended_commitment_mw", ""),
                opt.get("original_expected_penalty_inr", ""),
                opt.get("optimized_expected_penalty_inr", ""),
                opt.get("revision_allowed", ""),
            ])
    return out_path


def generate_pdf_report(
    filename_stem: str,
    plant: Dict[str, Any],
    forecast_data: Dict[str, Any],
    optimization_data: Dict[str, Any],
) -> Path:
    out_path = Path(settings.REPORTS_DIR) / f"{filename_stem}.pdf"
    doc = SimpleDocTemplate(str(out_path), pagesize=A4)
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("SolarCast AI — Mission Forecast & Penalty Optimization Report", styles["Title"]))
    elements.append(Paragraph(f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", styles["Normal"]))
    elements.append(Spacer(1, 12))

    elements.append(Paragraph(f"<b>Solar Plant:</b> {plant['name']} ({plant['state']}, India)", styles["Normal"]))
    elements.append(Paragraph(f"<b>Installed / Available Capacity:</b> {plant['installed_capacity_mw']} MW / {plant['available_capacity_mw']} MW", styles["Normal"]))
    elements.append(Paragraph(f"<b>Data Provenance:</b> Plant={plant['data_status']} | Forecast={forecast_data.get('data_status', 'FORECAST')} | Optimizer={optimization_data.get('data_status', 'ESTIMATED')}", styles["Normal"]))
    elements.append(Spacer(1, 12))

    elements.append(Paragraph(f"<b>AI Explanation:</b> {forecast_data.get('explanation_text', '')}", styles["Normal"]))
    elements.append(Paragraph(
        f"<b>Financial Summary ({optimization_data.get('risk_preference', 'BALANCED')}):</b> "
        f"Original Expected Penalty: INR {optimization_data.get('original_total_penalty_inr', 0):,.2f} | "
        f"Optimized Expected Penalty: INR {optimization_data.get('optimized_total_penalty_inr', 0):,.2f} | "
        f"Expected Savings: INR {optimization_data.get('expected_savings_inr', 0):,.2f} ({optimization_data.get('expected_savings_pct', 0)}%)",
        styles["Normal"],
    ))
    elements.append(Spacer(1, 14))

    table_data = [["Block", "Pred MW", "Pred MWh", "Cloud %", "Orig MW", "Rec MW", "Orig Pen", "Opt Pen"]]
    opt_ivs = optimization_data.get("intervals", [])
    for idx, iv in enumerate(forecast_data.get("intervals", [])):
        opt = opt_ivs[idx] if idx < len(opt_ivs) else {}
        table_data.append([
            str(iv["interval_index"]),
            f"{iv['predicted_power_mw']:.2f}",
            f"{iv['predicted_energy_mwh']:.2f}",
            f"{iv['expected_cloud_cover_pct']:.0f}%",
            f"{opt.get('original_commitment_mw', 0):.2f}",
            f"{opt.get('recommended_commitment_mw', 0):.2f}",
            f"{opt.get('original_expected_penalty_inr', 0):.0f}",
            f"{opt.get('optimized_expected_penalty_inr', 0):.0f}",
        ])

    t = Table(table_data)
    t.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#10243D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.whitesmoke),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ])
    )
    elements.append(t)
    elements.append(Spacer(1, 12))
    elements.append(Paragraph(f"<i>Note: {optimization_data.get('regulatory_note', '')}</i>", styles["Normal"]))
    doc.build(elements)
    return out_path
