# PagPahiya Database Schema (Phase 2)

All tables use UUID primary keys (`String(36)`) and UTC `created_at` / `updated_at` timestamps. The UI displays all dates in IST (`Asia/Kolkata`).
Geospatial distances use Haversine in [geo.py](file:///c:/Users/HP%20PAVILION/Desktop/Github%20Things/PagPahiya/backend/app/services/geo.py); PostGIS spatial queries are not yet used.

## Phase 1 Tables
- **`agencies`**: `id`, `name` (unique), `type` (`municipal`, `pwd`, `nhai`, `panchayat`).
- **`users`**: `id`, `name`, `email` (unique), `password_hash` (bcrypt), `role` (`officer`, `admin`), `agency_id` (FK -> `agencies.id`), `active`.
- **`road_segments`**: `id`, `name`, `center_lat`, `center_lng`, `radius_m`, `polygon_geojson` (JSON, nullable), `agency_id` (FK -> `agencies.id`).
- **`places`**: `id`, `name`, `type` (`school`, `market`, `station`, `bus_stop`, `worship`), `lat`, `lng`.
- **`cases`**: `id`, `public_id` (`PP-CASE-0001`), `category`, `title`, `description`, `lat`, `lng`, `address_note`, `status`, `priority_score`, `priority_band`, `score_breakdown` (JSON), `agency_id`, `due_at`, `escalation_level`, `assigned_at`, `repair_submitted_at`, `closed_at`, `reopen_count`, `repair_round`, `reject_reason`, `is_demo`, plus Phase 2 columns: `requires_safety_proof`, `near_miss_rate`, `safety_proof_verdict`, `closed_without_proof_reason`, `citizen_confirmed_at`.
- **`reports`**: `id`, `case_id` (FK -> `cases.id`), `tracking_code` (unique, private), `description`, `device_hash`.
- **`supports`**: `id`, `case_id` (FK -> `cases.id`), `device_hash`. Unique constraint on `(case_id, device_hash)`.
- **`confirmations`**: `id`, `case_id` (FK -> `cases.id`), `repair_round`, `device_hash`, `verdict` (`fixed`, `not_fixed`), `is_reporter`, `comment`.
- **`photos`**: `id`, `case_id` (FK -> `cases.id`), `report_id` (nullable FK -> `reports.id`), `kind` (`report`, `repair`), `file_path`, `thumb_path`, `approved`, `uploaded_by`, `manual_blur_boxes` (JSON, nullable).
- **`case_events`**: `id`, `case_id` (FK -> `cases.id`), `actor`, `type`, `from_status`, `to_status`, `note`, `is_public`.
- **`settings`**: `id`, `key` (unique), `value` (JSON: weights, thresholds, deadline_days, radii, safety_proof, category_seriousness, place_exposure).

## Phase 2 Tables
- **`safety_videos`**: `id`, `case_id` (FK -> `cases.id`), `kind` (`before`, `after`), `repair_round`, `recorded_at`, `duration_s`, `width`, `height`, `file_path`, `frame_path`, `zone_polygon` (JSON), `walker_crossings`, `uploaded_by`, `raw_deleted_at`.
- **`processing_jobs`**: `id`, `video_id` (FK -> `safety_videos.id`), `case_id` (FK -> `cases.id`), `status` (`queued`, `running`, `done`, `failed`), `progress`, `error_message`, `started_at`, `finished_at`.
- **`near_miss_events`**: `id`, `video_id` (FK -> `safety_videos.id`), `case_id` (FK -> `cases.id`), `event_time_s`, `pet_s`, `walker_track_id`, `rider_track_id`, `clip_path`, `review_status` (`pending`, `confirmed`, `false_detection`), `is_manual`, `reviewed_by`, `review_note`.
