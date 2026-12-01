# 03 – Resource Catalog

The initial set of reservable units. Admins can add, edit and deactivate resources later
(FR-RES-\*), so this list is **seed data**, not hard-coded logic.

| Key            | Name (en)          | Name (hu)         | Category | Units | Capacity per slot | Booking mode | Location     |
| -------------- | ------------------ | ----------------- | -------- | ----: | ----------------: | ------------ | ------------ |
| `bike-1`       | Fitness bicycle 1  | Szobakerékpár 1   | fitness  |     1 |                 1 | exclusive    | Gym          |
| `bike-2`       | Fitness bicycle 2  | Szobakerékpár 2   | fitness  |     1 |                 1 | exclusive    | Gym          |
| `treadmill-1`  | Treadmill 1        | Futópad 1         | fitness  |     1 |                 1 | exclusive    | Gym          |
| `treadmill-2`  | Treadmill 2        | Futópad 2         | fitness  |     1 |                 1 | exclusive    | Gym          |
| `elliptical-1` | Elliptical trainer | Elliptikus tréner | fitness  |     1 |                 1 | exclusive    | Gym          |
| `gym`          | Gym space          | Edzőterem         | space    |     1 |                 5 | shared       | Gym          |
| `relax-room`   | Common relax room  | Közös pihenőszoba | space    |     1 |                 1 | exclusive    | Ground floor |
| `sauna`        | Sauna              | Szauna            | space    |     1 |                 1 | exclusive    | Ground floor |
| `bbq`          | BBQ space (garden) | Grillező (kert)   | outdoor  |     1 |                 1 | exclusive    | Garden       |

**Booking modes**

- `exclusive` – one reservation at a time; overlapping reservations are impossible (DB constraint).
- `shared` – up to _capacity_ concurrent reservations (one person each); the gym space allows 5.

## Resource attributes (admin-editable)

| Attribute                | Type                      | Notes                                |
| ------------------------ | ------------------------- | ------------------------------------ |
| key                      | slug, unique              | Stable identifier used in seed/tests |
| name                     | text per locale           | hu, en, de, fr, es                   |
| description              | text per locale           | Optional; usage rules, equipment     |
| category                 | fitness / space / outdoor | Used for grouping in UI              |
| booking mode             | exclusive / shared        |                                      |
| capacity                 | integer ≥ 1               | 1 for exclusive                      |
| slot length (min)        | integer                   | BR-001                               |
| min / max duration (min) | integer                   | BR-002                               |
| opening hours            | per weekday from–to       | BR-004                               |
| advance window (days)    | integer                   | BR-005                               |
| requires check-in        | boolean                   | FR-CHK-\*                            |
| active                   | boolean                   | Inactive = hidden, no new bookings   |
| image                    | optional URL              | Static asset or storage              |
| sort order               | integer                   | UI ordering                          |

Maintenance windows (blackouts) are stored separately and block bookings for a period (FR-RES-004).

See [OQ-001](14-open-questions.md) on whether device reservations count towards the gym-space
capacity.
