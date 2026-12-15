"""Evaluate near-miss detection against a hand-labelled CSV of ground-truth events.

CSV format:
video_path,event_time_s,zone_polygon_json
Example:
sample_data/demo.mp4,12.5,"[[0.2,0.5],[0.8,0.5],[0.8,0.9],[0.2,0.9]]"
"""
import argparse
import csv
import json
from pathlib import Path
import sys
from typing import Dict, List, Tuple

import cv2

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.safety_geometry import (
    Track,
    TrackPoint,
    bottom_center,
    detect_near_misses,
    filter_riders_from_walkers,
    smooth_and_filter_tracks,
)


def run_detection_on_video(
    video_path: Path,
    zone_norm: List[List[float]],
    weights: str = "yolov8n.pt",
    pet_threshold_s: float = 1.5,
    frame_stride: int = 2,
    conf: float = 0.35,
) -> List[float]:
    from ultralytics import YOLO

    model = YOLO(weights)
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video: {video_path}")
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 15.0) or 15.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 640)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 360)

    cls_names = {0: "person", 1: "bicycle", 3: "motorcycle"}
    tracks_by_id: Dict[int, Track] = {}
    frame_idx = 0
    while True:
        ok, frame = cap.read()
        if not ok or frame is None:
            break
        if frame_idx % frame_stride == 0:
            results = model.track(
                frame,
                persist=True,
                tracker="bytetrack.yaml",
                classes=[0, 1, 3],
                conf=conf,
                device="cpu",
                verbose=False,
            )
            if results and results[0].boxes is not None and results[0].boxes.id is not None:
                boxes = results[0].boxes.xyxy.cpu().tolist()
                ids = results[0].boxes.id.int().cpu().tolist()
                clss = results[0].boxes.cls.int().cpu().tolist()
                t_s = frame_idx / fps
                for bbox, tid, cid in zip(boxes, ids, clss):
                    cname = cls_names.get(int(cid))
                    if not cname:
                        continue
                    b = (float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3]))
                    bx, by = bottom_center(b)
                    tr = tracks_by_id.setdefault(int(tid), Track(track_id=int(tid), cls=cname, points=[]))
                    tr.points.append(TrackPoint(frame_idx=frame_idx, time_s=t_s, x=bx, y=by, bbox=b))
        frame_idx += 1
    cap.release()

    zone_px = [(float(pt[0]) * width, float(pt[1]) * height) for pt in zone_norm]
    cleaned = smooth_and_filter_tracks(list(tracks_by_id.values()), window=3, min_points=3)
    walkers, riders = filter_riders_from_walkers(cleaned)
    hits = detect_near_misses(walkers, riders, zone_px, pet_threshold_s=pet_threshold_s)
    return [h.event_time_s for h in hits]


def match_events(
    predicted: List[float], ground_truth: List[float], tol_s: float = 2.0
) -> Tuple[int, int, int]:
    matched_gt = set()
    tp = 0
    for p in predicted:
        for idx, gt in enumerate(ground_truth):
            if idx not in matched_gt and abs(p - gt) <= tol_s:
                matched_gt.add(idx)
                tp += 1
                break
    fp = len(predicted) - tp
    fn = len(ground_truth) - tp
    return tp, fp, fn


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate PagPahiya near-miss detector against CSV labels.")
    parser.add_argument("--csv", required=True, help="Path to ground-truth CSV file.")
    parser.add_argument("--weights", default="yolov8n.pt", help="YOLO weights path.")
    parser.add_argument("--tol", type=float, default=2.0, help="Time match tolerance in seconds.")
    args = parser.parse_args()

    by_video: Dict[str, Tuple[List[float], List[List[float]]]] = {}
    with open(args.csv, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            vp = row["video_path"].strip()
            t = float(row["event_time_s"])
            zone = json.loads(row["zone_polygon_json"])
            if vp not in by_video:
                by_video[vp] = ([], zone)
            by_video[vp][0].append(t)

    total_tp = total_fp = total_fn = 0
    for vp, (gt_times, zone) in by_video.items():
        preds = run_detection_on_video(Path(vp), zone, weights=args.weights)
        tp, fp, fn = match_events(preds, gt_times, tol_s=args.tol)
        total_tp += tp
        total_fp += fp
        total_fn += fn
        print(f"{vp}: TP={tp}, FP={fp}, FN={fn} (predicted={preds}, gt={gt_times})")

    precision = total_tp / (total_tp + total_fp) if (total_tp + total_fp) > 0 else 0.0
    recall = total_tp / (total_tp + total_fn) if (total_tp + total_fn) > 0 else 0.0
    print(f"\nOverall Precision: {precision:.3f} | Recall: {recall:.3f}")


if __name__ == "__main__":
    main()
