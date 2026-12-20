# 03 – Resource Catalog

The initial set of reservable units. Admins can add, edit and deactivate resources later
(FR-RES-\*), so this list is **seed data**, not hard-coded logic.

| Key            | Name (en)               | Name (hu)            | Category | Capacity (places) | Booking mode        | Waitlist | Location     |
| -------------- | ----------------------- | -------------------- | -------- | ----------------: | ------------------- | :------: | ------------ |
| `bike-1`       | Fitness bicycle (left)  | Szobakerékpár (bal)  | fitness  |                 1 | exclusive           |   yes    | Gym          |
| `bike-2`       | Fitness bicycle (right) | Szobakerékpár (jobb) | fitness  |                 1 | exclusive           |   yes    | Gym          |
| `treadmill-1`  | Treadmill (left)        | Futópad (bal)        | fitness  |                 1 | exclusive           |   yes    | Gym          |
| `treadmill-2`  | Treadmill (right)       | Futópad (jobb)       | fitness  |                 1 | exclusive           |   yes    | Gym          |
| `elliptical-1` | Elliptical trainer      | Elliptikus tréner    | fitness  |                 1 | exclusive           |   yes    | Gym          |
| `gym`          | Gym space               | Edzőterem            | space    |                 5 | shared              |   yes    | Gym          |
| `relax-room`   | Common relax room       | Közös pihenőszoba    | space    |                 1 | exclusive           |   yes    | Ground floor |
| `sauna`        | Sauna                   | Szauna               | space    |                 4 | exclusive_or_shared |   yes    | Ground floor |
| `bbq`          | BBQ space (garden)      | Grillező (kert)      | outdoor  |   1 reservation ¹ | exclusive           |   yes    | Garden       |
| `pool`         | Swimming pool           | Medence              | outdoor  |         unlimited | shared              |    no    | Garden       |

¹ One reservation at a time; the number of people in the BBQ party is not limited.

**Booking modes** (rules: BR-014, BR-017)

- `exclusive` – one reservation at a time occupies the whole resource; overlapping reservations
  are impossible (DB constraint). No guest count is recorded.
- `shared` – concurrent reservations up to _capacity_ places; each reservation occupies
  1 + guests places (party size, BR-017). `capacity` may be **unlimited** (pool).
- `exclusive_or_shared` – the booker chooses per reservation: _exclusive_ occupies all places
  (only possible when nobody else is booked for that time); _shared_ occupies 1 + guests places
  and leaves the rest bookable by others (sauna: e.g. 1 + 2 guests = 3 places, 1 place left).

The **waitlist** (FR-BOOK-008) applies only to resources with a limited capacity – every resource
except the pool.

## Resource attributes (admin-editable)

| Attribute                | Type                                     | Notes                                      |
| ------------------------ | ---------------------------------------- | ------------------------------------------ |
| key                      | slug, unique                             | Stable identifier used in seed/tests       |
| name                     | text per locale                          | hu, en, de, fr, es                         |
| description              | text per locale                          | Optional; usage rules, equipment           |
| category                 | fitness / space / outdoor                | Used for grouping in UI                    |
| booking mode             | exclusive / shared / exclusive_or_shared | BR-014                                     |
| capacity                 | integer ≥ 1 or unlimited                 | 1 for exclusive; unlimited only for shared |
| min / max duration (min) | integer                                  | BR-002 (default minimum 10 min)            |
| opening hours            | per weekday from–to                      | BR-004                                     |
| cleaning windows         | per weekday from–to (recurring)          | BR-016, shown as info in the booking view  |
| advance window (days)    | integer                                  | BR-005                                     |
| lead time (min)          | integer ≥ 0                              | BR-019 (default 0)                         |
| season start / end       | optional day + month                     | BR-020; empty = all year                   |
| active                   | boolean                                  | Inactive = hidden, no new bookings         |
| image                    | optional URL                             | Static asset or storage                    |
| sort order               | integer                                  | UI ordering                                |

There are no predefined time blocks: start and end times are flexible in 5-minute steps (BR-015).
Maintenance windows (blackouts) are stored separately and block bookings for a period (FR-RES-004).
The resource remains visible to residents and is marked as under maintenance; its reason is shown
when provided. Check-in is optional for every reservation and is not a resource attribute.

The fitness devices stand in the gym, but device reservations do not count towards the gym-space
capacity (BR-014).
