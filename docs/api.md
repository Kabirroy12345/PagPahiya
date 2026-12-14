# PagPahiya API Reference (Phase 1)

Base prefix: `/api`. Interactive OpenAPI documentation is available at `/docs`.
All errors return `{ "error": { "code", "message", "fields" } }`.

## Public Endpoints
- `GET /api/meta`: Categories, statuses, and default map center/zoom.
- `GET /api/cases`: Filterable list (`status`, `category`, `band`, `bbox`, `page`, `page_size`). Tracking codes are never included.
- `GET /api/cases/nearby?lat&lng&category`: Open cases of the same category within 30 m.
- `GET /api/cases/{public_id}`: Case details, score breakdown, approved photos, public timeline.
- `POST /api/reports`: Multipart form (`category`, `title`, `description`, `lat`, `lng`, `address_note`, optional `join_case_id`, up to 3 `photos`). Rate-limited to 5/hour per device + IP.
- `POST /api/cases/{public_id}/support`: Record "I face this too" and recalculate priority.
- `GET /api/track/{tracking_code}`: Private tracking view with before/after photos.
- `POST /api/cases/{public_id}/confirm`: Submit `fixed` or `not_fixed` via `tracking_code` or supporter location within 100 m. Staff accounts are blocked.
- `GET /api/stats/public`: Live aggregate counts.
- `GET /api/photos/{photo_id}/file` & `/thumb`: Serves approved photos (or unapproved photos to authenticated staff).

## Staff Endpoints (JWT Bearer)
- `POST /api/auth/login` & `GET /api/auth/me`
- `GET /api/staff/dashboard` & `GET /api/staff/cases` (officers restricted to their agency)
- `GET /api/staff/cases/{id}`
- `POST /api/staff/cases/{id}/start` (`assigned`/`reopened` -> `in_progress`)
- `POST /api/staff/cases/{id}/repair` (multipart: `note` + `photo` -> `repair_submitted`)

## Admin Endpoints (JWT Bearer, `role=admin`)
- `GET /api/admin/agencies`
- `GET /api/admin/photos/pending`
- `POST /api/admin/cases/{id}/assign` (optional `save_segment_name` + `save_segment_radius_m`)
- `POST /api/admin/cases/{id}/reject` (requires `reason`)
- `POST /api/admin/photos/{id}/approve`
- `GET, PUT /api/admin/settings`
- `POST /api/admin/escalation/run`
