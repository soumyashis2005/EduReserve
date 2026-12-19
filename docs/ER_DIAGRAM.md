# Entity-Relationship Diagram (ER Diagram)
## EduReserve — Learn. Explore. Reserve.

> Database entity design for **EduReserve** (*A Smart Online Course Reservation Platform*). Full schema attributes, constraints, and Mermaid ER diagram will be finalized in the documentation phase.

## Core Entities
1. `users` (`1:1` with `students` and `coordinators`)
2. `categories` (`1:N` with `courses`)
3. `courses` (`M:N` self-reference via `course_prerequisites`)
4. `student_completed_courses` (`M:N` between `students` and `courses`)
5. `course_offerings` (`N:1` with `courses` and `coordinators`)
6. `reservations` (`N:1` with `students` and `course_offerings`)
7. `waitlist_entries` (`1:1` with `reservations`, `N:1` with `students` and `course_offerings`)
8. `notifications` (`N:1` with `users`)
9. `audit_logs` (`N:1` with `users`)
