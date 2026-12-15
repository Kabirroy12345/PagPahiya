from dataclasses import dataclass
import math
from typing import Dict, List, Optional, Tuple


BBox = Tuple[float, float, float, float]  # x1, y1, x2, y2
Point2D = Tuple[float, float]


@dataclass
class TrackPoint:
    frame_idx: int
    time_s: float
    x: float  # bottom-centre x
    y: float  # bottom-centre y
    bbox: BBox


@dataclass
class Track:
    track_id: int
    cls: str  # "person", "bicycle", "motorcycle"
    points: List[TrackPoint]


@dataclass
class NearMissCandidate:
    walker_track_id: int
    rider_track_id: int
    event_time_s: float
    pet_s: float
    crossing_x: float
    crossing_y: float


def bottom_center(bbox: BBox) -> Point2D:
    x1, _y1, x2, y2 = bbox
    return ((x1 + x2) / 2.0, y2)


def box_iou(b1: BBox, b2: BBox) -> float:
    ix1 = max(b1[0], b2[0])
    iy1 = max(b1[1], b2[1])
    ix2 = min(b1[2], b2[2])
    iy2 = min(b1[3], b2[3])
    iw = max(0.0, ix2 - ix1)
    ih = max(0.0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0.0:
        return 0.0
    a1 = max(0.0, (b1[2] - b1[0]) * (b1[3] - b1[1]))
    a2 = max(0.0, (b2[2] - b2[0]) * (b2[3] - b2[1]))
    union = a1 + a2 - inter
    return inter / union if union > 0.0 else 0.0


def box_overlap_fraction(person_box: BBox, vehicle_box: BBox) -> float:
    """Fraction of person_box area that overlaps vehicle_box (or expanded top half for rider)."""
    vx1, vy1, vx2, vy2 = vehicle_box
    vh = max(1.0, vy2 - vy1)
    # Riders sit on top of the two-wheeler, so expand vehicle top upward by 40% of its height
    expanded_v = (vx1, max(0.0, vy1 - 0.4 * vh), vx2, vy2)
    ix1 = max(person_box[0], expanded_v[0])
    iy1 = max(person_box[1], expanded_v[1])
    ix2 = min(person_box[2], expanded_v[2])
    iy2 = min(person_box[3], expanded_v[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    p_area = max(1e-6, (person_box[2] - person_box[0]) * (person_box[3] - person_box[1]))
    return inter / p_area


def _avg_velocity(track: Track) -> Point2D:
    if len(track.points) < 2:
        return (0.0, 0.0)
    p0, p1 = track.points[0], track.points[-1]
    dt = max(1e-6, p1.time_s - p0.time_s)
    return ((p1.x - p0.x) / dt, (p1.y - p0.y) / dt)


def filter_riders_from_walkers(
    tracks: List[Track],
    overlap_thresh: float = 0.25,
    min_shared_frames: int = 2,
) -> Tuple[List[Track], List[Track]]:
    """Exclude people who overlap a two-wheeler box and move with it."""
    persons = [t for t in tracks if t.cls == "person"]
    two_wheelers = [t for t in tracks if t.cls in {"bicycle", "motorcycle"}]

    tw_frame_map: Dict[int, Dict[int, TrackPoint]] = {
        tw.track_id: {pt.frame_idx: pt for pt in tw.points} for tw in two_wheelers
    }
    tw_vel: Dict[int, Point2D] = {tw.track_id: _avg_velocity(tw) for tw in two_wheelers}

    walkers: List[Track] = []
    for p in persons:
        p_vel = _avg_velocity(p)
        is_rider = False
        for tw in two_wheelers:
            tw_pts = tw_frame_map[tw.track_id]
            shared_overlap = 0
            for pt in p.points:
                tw_pt = tw_pts.get(pt.frame_idx)
                if tw_pt and box_overlap_fraction(pt.bbox, tw_pt.bbox) >= overlap_thresh:
                    shared_overlap += 1
            if shared_overlap >= min_shared_frames:
                vx1, vy1 = p_vel
                vx2, vy2 = tw_vel[tw.track_id]
                speed_tw = math.hypot(vx2, vy2)
                rel_diff = math.hypot(vx1 - vx2, vy1 - vy2)
                # Moving together: either both nearly stationary or velocity difference <= 50% of tw speed + small margin
                if rel_diff <= max(15.0, 0.55 * speed_tw):
                    is_rider = True
                    break
        if not is_rider:
            walkers.append(p)

    return walkers, two_wheelers


def smooth_and_filter_tracks(
    tracks: List[Track], window: int = 3, min_points: int = 3
) -> List[Track]:
    """Smooth ground positions with a moving average and discard very short tracks."""
    result: List[Track] = []
    half = max(0, window // 2)
    for t in tracks:
        if len(t.points) < min_points:
            continue
        pts = sorted(t.points, key=lambda p: p.frame_idx)
        smoothed: List[TrackPoint] = []
        for i, pt in enumerate(pts):
            lo = max(0, i - half)
            hi = min(len(pts), i + half + 1)
            slice_pts = pts[lo:hi]
            sx = sum(p.x for p in slice_pts) / len(slice_pts)
            sy = sum(p.y for p in slice_pts) / len(slice_pts)
            smoothed.append(
                TrackPoint(
                    frame_idx=pt.frame_idx,
                    time_s=pt.time_s,
                    x=sx,
                    y=sy,
                    bbox=pt.bbox,
                )
            )
        result.append(Track(track_id=t.track_id, cls=t.cls, points=smoothed))
    return result


def point_in_zone(x: float, y: float, zone_polygon: List[Point2D]) -> bool:
    if len(zone_polygon) < 3:
        return False
    inside = False
    n = len(zone_polygon)
    j = n - 1
    for i in range(n):
        xi, yi = zone_polygon[i]
        xj, yj = zone_polygon[j]
        if ((yi > y) != (yj > y)) and (
            x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi
        ):
            inside = not inside
        j = i
    return inside


def segment_intersection(
    p1: Point2D, p2: Point2D, p3: Point2D, p4: Point2D
) -> Optional[Tuple[float, float, float, float]]:
    """Return (ix, iy, u, v) if segment p1-p2 intersects p3-p4 with u,v in [0, 1]."""
    x1, y1 = p1
    x2, y2 = p2
    x3, y3 = p3
    x4, y4 = p4

    denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    if abs(denom) < 1e-9:
        return None

    u = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom
    v = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom

    if 0.0 <= u <= 1.0 and 0.0 <= v <= 1.0:
        ix = x1 + u * (x2 - x1)
        iy = y1 + u * (y2 - y1)
        return (ix, iy, u, v)
    return None


def count_zone_crossings(walkers: List[Track], zone_polygon: List[Point2D]) -> int:
    """Count unique walkers whose trajectory actually crosses through the zone (excluding stationary walkers)."""
    if len(zone_polygon) < 3:
        return 0
    xs = [p[0] for p in zone_polygon]
    ys = [p[1] for p in zone_polygon]
    zone_diag = math.hypot(max(xs) - min(xs), max(ys) - min(ys))
    min_travel = max(10.0, 0.12 * zone_diag)

    count = 0
    n = len(zone_polygon)
    for w in walkers:
        if len(w.points) < 2:
            continue
        in_flags = [point_in_zone(pt.x, pt.y, zone_polygon) for pt in w.points]
        if not any(in_flags):
            continue
        # Must either cross a zone boundary (had points outside too) OR travel >= min_travel inside
        has_outside = any(not f for f in in_flags)
        crossed_edge = False
        if not has_outside:
            # Check if displacement inside zone is significant
            inside_pts = [pt for pt, f in zip(w.points, in_flags) if f]
            disp = math.hypot(inside_pts[-1].x - inside_pts[0].x, inside_pts[-1].y - inside_pts[0].y)
            crossed_edge = disp >= min_travel
        else:
            # Verify at least one segment crosses a zone edge or enters & traverses
            for i in range(len(w.points) - 1):
                p1 = (w.points[i].x, w.points[i].y)
                p2 = (w.points[i + 1].x, w.points[i + 1].y)
                for j in range(n):
                    if segment_intersection(p1, p2, zone_polygon[j], zone_polygon[(j + 1) % n]):
                        crossed_edge = True
                        break
                if crossed_edge:
                    break
        if crossed_edge:
            count += 1
    return count


def detect_near_misses(
    walkers: List[Track],
    two_wheelers: List[Track],
    zone_polygon: List[Point2D],
    pet_threshold_s: float = 1.5,
) -> List[NearMissCandidate]:
    """Detect crossing paths inside zone_polygon with post-encroachment time <= pet_threshold_s."""
    candidates: List[NearMissCandidate] = []
    for w in walkers:
        if len(w.points) < 2:
            continue
        for r in two_wheelers:
            if len(r.points) < 2:
                continue
            best_for_pair: Optional[NearMissCandidate] = None
            for i in range(len(w.points) - 1):
                w1, w2 = w.points[i], w.points[i + 1]
                for j in range(len(r.points) - 1):
                    r1, r2 = r.points[j], r.points[j + 1]
                    hit = segment_intersection((w1.x, w1.y), (w2.x, w2.y), (r1.x, r1.y), (r2.x, r2.y))
                    if not hit:
                        continue
                    ix, iy, u, v = hit
                    if not point_in_zone(ix, iy, zone_polygon):
                        continue
                    tw_cross = w1.time_s + u * (w2.time_s - w1.time_s)
                    tr_cross = r1.time_s + v * (r2.time_s - r1.time_s)
                    pet_s = abs(tr_cross - tw_cross)
                    if pet_s <= pet_threshold_s:
                        cand = NearMissCandidate(
                            walker_track_id=w.track_id,
                            rider_track_id=r.track_id,
                            event_time_s=round(max(tw_cross, tr_cross), 2),
                            pet_s=round(pet_s, 3),
                            crossing_x=round(ix, 2),
                            crossing_y=round(iy, 2),
                        )
                        if best_for_pair is None or cand.pet_s < best_for_pair.pet_s:
                            best_for_pair = cand
            if best_for_pair is not None:
                candidates.append(best_for_pair)

    candidates.sort(key=lambda c: c.event_time_s)
    return candidates


def evaluate_before_after(
    *,
    before_crossings: int,
    before_near_misses: int,
    after_crossings: int,
    after_near_misses: int,
    min_crossings: int = 30,
    min_reduction_pct: float = 30.0,
) -> Dict[str, object]:
    """Compare before/after near-miss rates per 100 walker crossings."""
    before_rate = (
        round((before_near_misses / before_crossings) * 100.0, 2)
        if before_crossings > 0
        else None
    )
    after_rate = (
        round((after_near_misses / after_crossings) * 100.0, 2)
        if after_crossings > 0
        else None
    )

    if (
        before_crossings < min_crossings
        or after_crossings < min_crossings
        or before_near_misses < 1
        or before_rate is None
        or after_rate is None
    ):
        return {
            "verdict": "not_enough_data",
            "before_rate_per_100": before_rate,
            "after_rate_per_100": after_rate,
            "reduction_pct": None,
            "reason": (
                f"Requires at least {min_crossings} walker crossings in both videos "
                "and at least 1 confirmed near-miss in the before video."
            ),
        }

    reduction_pct = round(((before_rate - after_rate) / before_rate) * 100.0, 2)
    verdict = "passed" if reduction_pct >= min_reduction_pct else "still_risky"
    return {
        "verdict": verdict,
        "before_rate_per_100": before_rate,
        "after_rate_per_100": after_rate,
        "reduction_pct": reduction_pct,
        "reason": (
            f"Near-miss rate changed by {reduction_pct}% "
            f"(target >= {min_reduction_pct}% reduction)."
        ),
    }
