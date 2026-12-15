from app.services.safety_geometry import (
    Track,
    TrackPoint,
    count_zone_crossings,
    detect_near_misses,
    evaluate_before_after,
    filter_riders_from_walkers,
    smooth_and_filter_tracks,
)

ZONE = [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0)]


def _make_track(tid: int, cls: str, coords: list[tuple[int, float, float, float]], w: float = 20.0, h: float = 40.0) -> Track:
    pts = [
        TrackPoint(
            frame_idx=f,
            time_s=t,
            x=x,
            y=y,
            bbox=(x - w / 2, y - h, x + w / 2, y),
        )
        for f, t, x, y in coords
    ]
    return Track(track_id=tid, cls=cls, points=pts)


def test_crossing_within_and_outside_pet():
    # Walker crosses (50, 50) at t=2.0s; Rider 1 crosses (50, 50) at t=3.2s (PET=1.2s <= 1.5s)
    walker = _make_track(1, "person", [(0, 0.0, 10.0, 50.0), (10, 2.0, 50.0, 50.0), (20, 4.0, 90.0, 50.0)])
    rider_close = _make_track(2, "motorcycle", [(10, 2.2, 50.0, 10.0), (16, 3.2, 50.0, 50.0), (22, 4.2, 50.0, 90.0)])
    # Rider 2 crosses (50, 50) at t=5.0s (PET=3.0s > 1.5s)
    rider_far = _make_track(3, "motorcycle", [(20, 4.0, 50.0, 10.0), (25, 5.0, 50.0, 50.0), (30, 6.0, 50.0, 90.0)])

    hits = detect_near_misses([walker], [rider_close, rider_far], ZONE, pet_threshold_s=1.5)
    assert len(hits) == 1
    assert hits[0].rider_track_id == 2
    assert hits[0].pet_s == 1.2


def test_non_crossing_paths_and_outside_zone():
    # Parallel horizontal paths -> no intersection
    walker = _make_track(1, "person", [(0, 0.0, 10.0, 40.0), (10, 2.0, 90.0, 40.0)])
    rider_parallel = _make_track(2, "motorcycle", [(0, 0.0, 10.0, 60.0), (10, 2.0, 90.0, 60.0)])
    # Crossing at (150, 50) -> outside ZONE
    rider_outside = _make_track(3, "motorcycle", [(0, 0.0, 150.0, 10.0), (10, 2.0, 150.0, 90.0)])
    walker_ext = _make_track(4, "person", [(0, 0.0, 110.0, 50.0), (10, 2.0, 190.0, 50.0)])

    assert detect_near_misses([walker, walker_ext], [rider_parallel, rider_outside], ZONE) == []


def test_rider_excluded_from_walkers():
    # Person sitting on motorcycle moving together -> excluded from walkers
    moto = _make_track(10, "motorcycle", [(0, 0.0, 10.0, 50.0), (1, 0.2, 20.0, 50.0), (2, 0.4, 30.0, 50.0)], w=30.0, h=30.0)
    rider_person = _make_track(11, "person", [(0, 0.0, 10.0, 45.0), (1, 0.2, 20.0, 45.0), (2, 0.4, 30.0, 45.0)], w=20.0, h=40.0)
    # True pedestrian walking elsewhere
    ped = _make_track(12, "person", [(0, 0.0, 80.0, 10.0), (1, 0.2, 80.0, 20.0), (2, 0.4, 80.0, 30.0)], w=15.0, h=40.0)

    walkers, tws = filter_riders_from_walkers([moto, rider_person, ped])
    assert [w.track_id for w in walkers] == [12]
    assert [t.track_id for t in tws] == [10]
    assert count_zone_crossings(walkers, ZONE) == 1


def test_smooth_and_discard_short_tracks():
    short = _make_track(1, "person", [(0, 0.0, 10.0, 10.0), (1, 0.2, 12.0, 10.0)])
    valid = _make_track(2, "person", [(0, 0.0, 10.0, 10.0), (1, 0.2, 20.0, 10.0), (2, 0.4, 30.0, 10.0)])
    cleaned = smooth_and_filter_tracks([short, valid], window=3, min_points=3)
    assert len(cleaned) == 1
    assert cleaned[0].track_id == 2


def test_before_after_decision_boundaries():
    # Too few crossings -> not_enough_data
    res1 = evaluate_before_after(
        before_crossings=29, before_near_misses=5, after_crossings=40, after_near_misses=0
    )
    assert res1["verdict"] == "not_enough_data"

    # Zero before near-misses -> not_enough_data
    res2 = evaluate_before_after(
        before_crossings=40, before_near_misses=0, after_crossings=40, after_near_misses=0
    )
    assert res2["verdict"] == "not_enough_data"

    # Exactly 30% reduction -> passed (before: 10/100=10.0, after: 7/100=7.0 -> 30.0% reduction)
    res3 = evaluate_before_after(
        before_crossings=100, before_near_misses=10, after_crossings=100, after_near_misses=7
    )
    assert res3["verdict"] == "passed"
    assert res3["reduction_pct"] == 30.0

    # 29% reduction -> still_risky
    res4 = evaluate_before_after(
        before_crossings=100, before_near_misses=10, after_crossings=100, after_near_misses=7.1  # type: ignore[arg-type]
    )
    assert res4["verdict"] == "still_risky"
