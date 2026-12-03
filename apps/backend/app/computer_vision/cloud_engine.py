import base64
import io
import math
from typing import Any, Dict, List, Optional
import cv2
import numpy as np
from PIL import Image

from app.core.provenance import DataStatus, now_utc


def _array_to_base64_png(arr: np.ndarray) -> str:
    img = Image.fromarray(arr)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def detect_clouds_from_frame(
    frame: np.ndarray,
    threshold: int = 115,
    data_status: DataStatus = DataStatus.SIMULATED,
    ground_truth_mask: Optional[np.ndarray] = None,
) -> Dict[str, Any]:
    """
    Segments clouds from a single-channel or RGB satellite frame using adaptive thresholding
    and morphological cleanup, returning coverage %, density class, visual overlay, and
    optional segmentation metrics (IoU, Dice, Precision, Recall).
    """
    if frame.ndim == 3:
        gray = cv2.cvtColor(frame, cv2.COLOR_RGB2GRAY)
    else:
        gray = frame.copy()

    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    _, binary = cv2.threshold(blurred, threshold, 255, cv2.THRESH_BINARY)
    kernel = np.ones((3, 3), np.uint8)
    cleaned = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_CLOSE, kernel)

    cloud_pixels = int(np.sum(cleaned > 0))
    total_pixels = int(cleaned.size)
    cloud_cover_pct = round((cloud_pixels / max(1, total_pixels)) * 100.0, 2)

    if cloud_cover_pct < 12.0:
        density_class = "CLEAR"
    elif cloud_cover_pct < 35.0:
        density_class = "SCATTERED"
    elif cloud_cover_pct < 70.0:
        density_class = "BROKEN"
    else:
        density_class = "OVERCAST"

    mean_intensity = float(np.mean(gray[cleaned > 0])) if cloud_pixels > 0 else 0.0
    optical_depth_est = round(min(4.5, max(0.0, (mean_intensity - threshold) / 45.0)), 2)

    # Build cyan-tinted cloud mask overlay RGBA -> RGB
    h, w = gray.shape
    overlay = np.zeros((h, w, 3), dtype=np.uint8)
    overlay[:, :, 0] = (gray * 0.45).astype(np.uint8)
    overlay[:, :, 1] = np.where(cleaned > 0, np.minimum(255, gray + 40), (gray * 0.55).astype(np.uint8))
    overlay[:, :, 2] = np.where(cleaned > 0, 255, (gray * 0.7).astype(np.uint8))

    # Draw plant target crosshair at center
    cx, cy = w // 2, h // 2
    cv2.circle(overlay, (cx, cy), 5, (255, 181, 71), 1)

    metrics: Optional[Dict[str, float]] = None
    if ground_truth_mask is not None and ground_truth_mask.shape == cleaned.shape:
        pred = cleaned > 0
        gt = ground_truth_mask > 0
        tp = float(np.sum(pred & gt))
        fp = float(np.sum(pred & ~gt))
        fn = float(np.sum(~pred & gt))
        iou = tp / max(1.0, tp + fp + fn)
        dice = (2.0 * tp) / max(1.0, 2.0 * tp + fp + fn)
        precision = tp / max(1.0, tp + fp)
        recall = tp / max(1.0, tp + fn)
        metrics = {
            "iou": round(iou, 4),
            "dice": round(dice, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
        }

    return {
        "cloud_cover_pct": cloud_cover_pct,
        "cloud_density_class": density_class,
        "optical_depth_est": optical_depth_est,
        "raw_image_b64": _array_to_base64_png(gray),
        "mask_overlay_b64": _array_to_base64_png(overlay),
        "binary_mask": cleaned,
        "segmentation_metrics": metrics,
        "data_status": data_status,
        "timestamp": now_utc(),
    }


def forecast_cloud_motion_optical_flow(
    frame_t0: np.ndarray,
    frame_t1: np.ndarray,
    dt_minutes: float = 15.0,
    km_per_pixel: float = 2.0,
    data_status: DataStatus = DataStatus.SIMULATED,
) -> Dict[str, Any]:
    """
    Computes dense Farneback optical flow between two consecutive satellite frames,
    estimates cloud velocity (m/s) and direction, advects cloud masks across
    [15, 30, 45, 60, 90, 120] minute horizons, and calculates cloud arrival ETA at plant center.
    """
    g0 = cv2.cvtColor(frame_t0, cv2.COLOR_RGB2GRAY) if frame_t0.ndim == 3 else frame_t0
    g1 = cv2.cvtColor(frame_t1, cv2.COLOR_RGB2GRAY) if frame_t1.ndim == 3 else frame_t1

    flow = cv2.calcOpticalFlowFarneback(
        g0, g1, None, pyr_scale=0.5, levels=3, winsize=15, iterations=3, poly_n=5, poly_sigma=1.2, flags=0
    )

    # Focus on moving cloud pixels
    cloud_mask = g1 > 115
    if np.sum(cloud_mask) > 10:
        mean_dx = float(np.median(flow[..., 0][cloud_mask]))
        mean_dy = float(np.median(flow[..., 1][cloud_mask]))
    else:
        mean_dx = float(np.mean(flow[..., 0]))
        mean_dy = float(np.mean(flow[..., 1]))

    # Convert pixel/frame displacement to m/s
    meters_per_pixel = km_per_pixel * 1000.0
    dt_seconds = dt_minutes * 60.0
    u_mps = (mean_dx * meters_per_pixel) / dt_seconds
    v_mps = (mean_dy * meters_per_pixel) / dt_seconds
    speed_mps = math.hypot(u_mps, v_mps)
    direction_deg = (math.degrees(math.atan2(mean_dx, -mean_dy)) + 360.0) % 360.0

    h, w = g1.shape
    cx, cy = w // 2, h // 2
    horizons = [15, 30, 45, 60, 90, 120]
    predictions: List[Dict[str, Any]] = []

    # Plant ROI (central 24x24 km patch)
    roi_r = 6
    arrival_eta_minutes: Optional[float] = None

    for hz in horizons:
        steps = hz / dt_minutes
        shift_x = mean_dx * steps
        shift_y = mean_dy * steps
        M = np.float32([[1, 0, shift_x], [0, 1, shift_y]])
        advected = cv2.warpAffine(g1, M, (w, h), borderMode=cv2.BORDER_CONSTANT, borderValue=35)
        roi = advected[max(0, cy - roi_r) : min(h, cy + roi_r), max(0, cx - roi_r) : min(w, cx + roi_r)]
        roi_cloud_pct = round(float(np.mean(roi > 115) * 100.0), 2)
        confidence = round(max(0.45, 0.94 - (hz / 120.0) * 0.36), 3)

        if arrival_eta_minutes is None and roi_cloud_pct >= 25.0:
            arrival_eta_minutes = float(hz)

        predictions.append(
            {
                "horizon_minutes": hz,
                "predicted_cloud_cover_pct": roi_cloud_pct,
                "shift_x_px": round(shift_x, 2),
                "shift_y_px": round(shift_y, 2),
                "confidence": confidence,
            }
        )

    # Sample sparse optical flow vectors for UI visualization
    vectors: List[Dict[str, float]] = []
    step = max(12, w // 8)
    for y_idx in range(step // 2, h, step):
        for x_idx in range(step // 2, w, step):
            vx = float(flow[y_idx, x_idx, 0])
            vy = float(flow[y_idx, x_idx, 1])
            if math.hypot(vx, vy) > 0.3:
                vectors.append({"x": x_idx, "y": y_idx, "dx": round(vx, 2), "dy": round(vy, 2)})

    return {
        "method": "OpenCV Farneback Dense Optical Flow",
        "velocity_u_mps": round(u_mps, 2),
        "velocity_v_mps": round(v_mps, 2),
        "speed_mps": round(speed_mps, 2),
        "direction_deg": round(direction_deg, 1),
        "arrival_eta_minutes": arrival_eta_minutes,
        "arrival_uncertainty_minutes": 10.0 if arrival_eta_minutes is not None else None,
        "horizons": predictions,
        "vectors": vectors[:48],
        "data_status": data_status,
        "issued_at": now_utc(),
    }
