import math
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models import Case, Place, RoadSegment

EARTH_RADIUS_M = 6_371_000.0

CLOSED_STATUSES = {"verified_closed", "rejected"}


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in meters between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_M * c


def point_in_polygon(lat: float, lng: float, polygon_geojson: Dict[str, Any]) -> bool:
    """Ray-casting check for GeoJSON Polygon coordinates ([lng, lat] pairs)."""
    coords = polygon_geojson.get("coordinates")
    if not coords or not isinstance(coords, list):
        return False
    ring = coords[0]
    if not ring or len(ring) < 3:
        return False

    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]  # lng, lat
        xj, yj = ring[j][0], ring[j][1]
        intersect = ((yi > lat) != (yj > lat)) and (
            lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside


def is_within_radius(
    lat1: float, lng1: float, lat2: float, lng2: float, radius_m: float
) -> bool:
    return haversine_m(lat1, lng1, lat2, lng2) <= radius_m


def find_places_within_radius(
    db: Session, lat: float, lng: float, radius_m: float
) -> List[Tuple[Place, float]]:
    """Find all places within radius_m using bounding-box prefilter + Haversine."""
    lat_delta = radius_m / 111_000.0
    lng_delta = radius_m / (111_000.0 * max(0.1, math.cos(math.radians(lat))))

    candidates = (
        db.query(Place)
        .filter(
            Place.lat.between(lat - lat_delta, lat + lat_delta),
            Place.lng.between(lng - lng_delta, lng + lng_delta),
        )
        .all()
    )
    results: List[Tuple[Place, float]] = []
    for place in candidates:
        dist = haversine_m(lat, lng, place.lat, place.lng)
        if dist <= radius_m:
            results.append((place, dist))
    results.sort(key=lambda item: item[1])
    return results


def find_matching_road_segment(
    db: Session, lat: float, lng: float
) -> Optional[RoadSegment]:
    """Match a coordinate to a RoadSegment (polygon first, then closest center+radius)."""
    segments = db.query(RoadSegment).all()
    best_match: Optional[RoadSegment] = None
    best_dist = float("inf")

    for seg in segments:
        if seg.polygon_geojson and point_in_polygon(lat, lng, seg.polygon_geojson):
            return seg
        dist = haversine_m(lat, lng, seg.center_lat, seg.center_lng)
        if dist <= seg.radius_m and dist < best_dist:
            best_dist = dist
            best_match = seg

    return best_match


def find_nearby_open_cases(
    db: Session,
    lat: float,
    lng: float,
    category: Optional[str] = None,
    radius_m: float = 30.0,
) -> List[Tuple[Case, float]]:
    """Find open cases within radius_m (optionally filtered by category)."""
    lat_delta = radius_m / 111_000.0
    lng_delta = radius_m / (111_000.0 * max(0.1, math.cos(math.radians(lat))))

    query = db.query(Case).filter(
        ~Case.status.in_(CLOSED_STATUSES),
        Case.lat.between(lat - lat_delta, lat + lat_delta),
        Case.lng.between(lng - lng_delta, lng + lng_delta),
    )
    if category:
        query = query.filter(Case.category == category)

    candidates = query.all()
    results: List[Tuple[Case, float]] = []
    for case in candidates:
        dist = haversine_m(lat, lng, case.lat, case.lng)
        if dist <= radius_m:
            results.append((case, dist))
    results.sort(key=lambda item: item[1])
    return results
