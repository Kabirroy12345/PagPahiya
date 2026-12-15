# PagPahiya API Reference (Phase 2)

Base prefix: `/api`. Interactive OpenAPI documentation is available at `/docs`.
All errors return `{ "error": { "code", "message", "fields" } }`.

## Public Endpoints
- `GET /api/meta`: Categories, statuses (including `repaired_still_risky`, `not_enough_data`), and default map center/zoom.
- `GET /api/cases`: Filterable list (`status`, `category`, `band`, `bbox`, `page`, `page_size`). Tracking codes are never included.
- `GET /api/cases/nearby?lat&lng&category`: Open cases of the same category within 30 m.
- `GET /api/cases/{public_id}`: Case details, score breakdown, plain-word `safety_summary`, approved photos, public timeline.
- `POST /api/reports`: Multipart form (`category`, `title`, `description`, `lat`, `lng`, `address_note`, optional `join_case_id`, up to 3 `photos`). Rate-limited to 5/hour per IP and per device.
- `POST /api/cases/{public_id}/support`: Record "I face this too" and recalculate priority (20/min per IP & device).
- `GET /api/track/{tracking_code}`: Private tracking view with before/after photos and `safety_summary`.
- `POST /api/cases/{public_id}/confirm`: Submit `fixed` or `not_fixed` via original `tracking_code` or supporter location within 100 m (20/min per IP & device). Staff accounts are blocked.
- `GET /api/stats/public`: Live aggregate counts.
- `GET /api/photos/{photo_id}/file` & `/thumb`: Serves approved photos (or unapproved photos to authenticated admin or owning agency officer).

## Staff Endpoints (JWT Bearer)
- `POST /api/auth/login` (10/min per IP) & `GET /api/auth/me`
- `GET /api/staff/dashboard` & `GET /api/staff/cases` (officers restricted to their agency)
- `GET /api/staff/cases/{id}`
- `POST /api/staff/cases/{id}/start` (`assigned`, `reopened`, `repaired_still_risky`, `not_enough_data` -> `in_progress`)
- `POST /api/staff/cases/{id}/repair` (multipart: `note` + `photo` -> `repair_submitted`)
- `GET /api/staff/cases/{id}/safety-proof`: Videos, jobs, events, and before/after comparison.
- `POST /api/staff/cases/{id}/videos`: Upload `before` or `after` MP4/MOV video (<= 200 MB, <= 10 min).
- `GET /api/staff/videos/{video_id}/frame`: First frame JPEG (blurred) for zone drawing.
- `PUT /api/staff/videos/{video_id}/zone`: Save crossing zone polygon and queue background processing job.
- `GET /api/staff/jobs/{job_id}`: Job status and progress.
- `GET /api/staff/events/{event_id}/clip`: Blurred MP4 review clip.
- `POST /api/staff/events/{event_id}/review`: Mark event `confirmed` or `false_detection`.
- `POST /api/staff/videos/{video_id}/events/manual`: Add missed near-miss event.

## Admin Endpoints (JWT Bearer, `role=admin`)
- `GET /api/admin/agencies`
- `GET /api/admin/photos/pending`
- `POST /api/admin/cases/{id}/assign` (optional `save_segment_name` + `save_segment_radius_m`)
- `POST /api/admin/cases/{id}/reject` (requires `reason`)
- `POST /api/admin/photos/{id}/approve` (accepts optional `manual_blur_boxes`)
- `GET, PUT /api/admin/settings` (strict Pydantic validation)
- `POST /api/admin/escalation/run`
- `POST /api/admin/cases/{id}/safety-proof/toggle` (requires `reason`)
- `POST /api/admin/cases/{id}/close-without-proof` (requires `reason`)
