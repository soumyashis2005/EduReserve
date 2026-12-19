-- ============================================================================
-- EduReserve (Learn. Explore. Reserve.) — Synthetic Academic Seed Data
-- Demo Passwords:
--   Admin:       Admin@123
--   Coordinator: Coord@123
--   Student:     Student@123
-- ============================================================================

USE online_course_reservation_db;

-- Clear existing synthetic records safely in dependency order

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE notifications;
TRUNCATE TABLE waitlist_entries;
TRUNCATE TABLE reservations;
TRUNCATE TABLE course_offerings;
TRUNCATE TABLE student_completed_courses;
TRUNCATE TABLE course_prerequisites;
TRUNCATE TABLE courses;
TRUNCATE TABLE categories;
TRUNCATE TABLE coordinators;
TRUNCATE TABLE students;
TRUNCATE TABLE users;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users
INSERT INTO users (id, email, password_hash, full_name, role, is_active) VALUES
(1, 'admin@coursereserve.edu', 'scrypt:32768:8:1$c9v0lmxGTA1KTwJq$e25ca0fd349793fcd885fec1699ac3630700a5486fcaeb79e7a04135d65f4851c2fec5148aa201e9eda2330f832571a35f7c6942c0f7399ec1e8ca7c167d25ff', 'Dr. Evelyn Harper', 'admin', 1),
(2, 'coord.cs@coursereserve.edu', 'scrypt:32768:8:1$W20p6F7tNDJrDL2b$ee5628bab06156a80150adb028a4e3afc494622342dc0bc1fa4960a2834d09f56e8915560902fefd2985a97964c064f4d8cdeb5d248d04713422720311feea47', 'Prof. Marcus Vance', 'coordinator', 1),
(3, 'coord.ds@coursereserve.edu', 'scrypt:32768:8:1$W20p6F7tNDJrDL2b$ee5628bab06156a80150adb028a4e3afc494622342dc0bc1fa4960a2834d09f56e8915560902fefd2985a97964c064f4d8cdeb5d248d04713422720311feea47', 'Dr. Priya Nair', 'coordinator', 1),
(4, 'aarav.sharma@student.edu', 'scrypt:32768:8:1$XpP4aKhvNY6r135a$b9d69caf60f59ee833b46a373fb64fa6c01f946117e6606146534140c0dcb491e50ba033cf4f50992c5321a1d00ca9b63fc254c22e3ad0601a490866dccaafb6', 'Aarav Sharma', 'student', 1),
(5, 'maya.lin@student.edu', 'scrypt:32768:8:1$XpP4aKhvNY6r135a$b9d69caf60f59ee833b46a373fb64fa6c01f946117e6606146534140c0dcb491e50ba033cf4f50992c5321a1d00ca9b63fc254c22e3ad0601a490866dccaafb6', 'Maya Lin', 'student', 1),
(6, 'liam.oconnor@student.edu', 'scrypt:32768:8:1$XpP4aKhvNY6r135a$b9d69caf60f59ee833b46a373fb64fa6c01f946117e6606146534140c0dcb491e50ba033cf4f50992c5321a1d00ca9b63fc254c22e3ad0601a490866dccaafb6', 'Liam O''Connor', 'student', 1),
(7, 'sara.ahmed@student.edu', 'scrypt:32768:8:1$XpP4aKhvNY6r135a$b9d69caf60f59ee833b46a373fb64fa6c01f946117e6606146534140c0dcb491e50ba033cf4f50992c5321a1d00ca9b63fc254c22e3ad0601a490866dccaafb6', 'Sara Ahmed', 'student', 1);

-- 2. Coordinators
INSERT INTO coordinators (id, user_id, employee_id, department, designation) VALUES
(1, 2, 'EMP-101', 'Computer Science', 'Senior Course Coordinator'),
(2, 3, 'EMP-102', 'Data Science & AI', 'Program Coordinator');

-- 3. Students
INSERT INTO students (id, user_id, student_number, programme, semester, phone) VALUES
(1, 4, 'STU-2026-001', 'B.Tech CS', 4, '+91-9876543210'),
(2, 5, 'STU-2026-002', 'B.Tech CS', 2, '+91-9876543211'),
(3, 6, 'STU-2026-003', 'B.Sc Data Science', 4, '+91-9876543212'),
(4, 7, 'STU-2026-004', 'B.Tech CS', 6, '+91-9876543213');

-- 4. Categories
INSERT INTO categories (id, name, slug, description) VALUES
(1, 'Computer Science', 'computer-science', 'Core programming, algorithms, operating systems, and software engineering.'),
(2, 'Data Science & AI', 'data-science-ai', 'Statistical learning, machine learning, neural networks, and analytics.'),
(3, 'Cloud & DevOps', 'cloud-devops', 'Distributed systems, container orchestration, and CI/CD pipelines.'),
(4, 'Cybersecurity', 'cybersecurity', 'Network defense, cryptography, and secure application engineering.'),
(5, 'UI/UX & Product Design', 'ui-ux-design', 'Human-computer interaction, design systems, and usability engineering.');

-- 5. Courses
INSERT INTO courses (id, course_code, title, description, category_id, credits, instructor_name, image_url, is_active) VALUES
(1, 'CS101', 'Programming Fundamentals with Python', 'Structured problem solving, control flow, data types, functions, and modular software design using Python.', 1, 4, 'Dr. Alan Rivera', 'https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=800&q=80', 1),
(2, 'CS201', 'Data Structures & Algorithms', 'Trees, graphs, hash tables, dynamic programming, and asymptotic complexity analysis.', 1, 4, 'Prof. Marcus Vance', 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80', 1),
(3, 'CS301', 'Database Management Systems', 'Relational algebra, normalization, SQL query optimization, transactions, and concurrency control.', 1, 4, 'Dr. Elena Rostova', 'https://images.unsplash.com/photo-1544383835-bda2bc66a55d?auto=format&fit=crop&w=800&q=80', 1),
(4, 'DS204', 'Applied Machine Learning', 'Supervised and unsupervised learning pipelines, feature engineering, model evaluation, and deployment.', 2, 4, 'Dr. Priya Nair', 'https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?auto=format&fit=crop&w=800&q=80', 1),
(5, 'CL302', 'Cloud Native Architecture', 'Microservices, Docker containers, managed cloud databases, and scalable RESTful APIs.', 3, 3, 'Prof. Noah Bennett', 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=800&q=80', 1),
(6, 'SEC210', 'Web Application Security', 'OWASP Top 10, JWT authentication design, input validation, and secure API architecture.', 4, 3, 'Dr. Hannah Cole', 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=800&q=80', 1),
(7, 'UX105', 'Design Systems & Accessibility', 'Typography, component libraries, responsive grids, and WCAG accessibility compliance.', 5, 3, 'Prof. Claire Brooks', 'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=800&q=80', 1),
(8, 'CS401', 'Distributed Systems Engineering', 'Consensus protocols, replication, fault tolerance, and distributed transactions.', 1, 4, 'Prof. Marcus Vance', 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80', 1);

-- 6. Prerequisites
INSERT INTO course_prerequisites (course_id, prerequisite_course_id) VALUES
(2, 1), -- CS201 requires CS101
(3, 2), -- CS301 requires CS201
(4, 1), -- DS204 requires CS101
(5, 3), -- CL302 requires CS301
(8, 2), -- CS401 requires CS201
(8, 3); -- CS401 requires CS301

-- 7. Student Completed Courses
INSERT INTO student_completed_courses (student_id, course_id, term_completed, grade) VALUES
(1, 1, 'Spring 2026', 'A'),   -- Aarav completed CS101
(1, 2, 'Fall 2026', 'A-'),    -- Aarav completed CS201 (eligible for CS301 & DS204)
(2, 1, 'Fall 2026', 'B+'),    -- Maya completed CS101 (missing CS201 for CS301!)
(3, 1, 'Spring 2026', 'A'),   -- Liam completed CS101
(4, 1, 'Fall 2025', 'A'),     -- Sara completed CS101, CS201, CS301
(4, 2, 'Spring 2026', 'A'),
(4, 3, 'Fall 2026', 'A-');

-- 8. Course Offerings (Window open Dec 2026 - Feb 2027, plus one expired offering)
INSERT INTO course_offerings (
    id, offering_code, course_id, coordinator_id, term, section, schedule, mode, location,
    capacity, eligible_programmes, min_semester, registration_start, registration_end,
    cancellation_deadline, waitlist_enabled, status
) VALUES
(1, 'CS101-S27-A', 1, 1, 'Spring 2027', 'A', 'Mon / Wed 09:00 - 10:30', 'Online', 'Virtual Lecture Hall 1', 30, 'ALL', 1, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(2, 'CS201-S27-A', 2, 1, 'Spring 2027', 'A', 'Tue / Thu 11:00 - 12:30', 'Offline', 'Block B - Room 204', 25, 'B.Tech CS,B.Sc Data Science', 2, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(3, 'CS301-S27-A', 3, 1, 'Spring 2027', 'A', 'Mon / Wed 14:00 - 15:30', 'Offline', 'Engineering Lab 3', 2, 'B.Tech CS', 3, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(4, 'DS204-S27-A', 4, 2, 'Spring 2027', 'A', 'Tue / Thu 15:00 - 16:30', 'Online', 'Zoom AI Studio', 2, 'B.Tech CS,B.Sc Data Science', 3, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(5, 'CL302-S27-A', 5, 1, 'Spring 2027', 'A', 'Fri 10:00 - 13:00', 'Online', 'Cloud Sandbox Room', 20, 'B.Tech CS', 4, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(6, 'SEC210-S27-A', 6, 1, 'Spring 2027', 'A', 'Wed 16:00 - 18:00', 'Offline', 'Cyber Lab 101', 18, 'ALL', 2, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(7, 'UX105-S27-A', 7, 2, 'Spring 2027', 'A', 'Thu 14:00 - 16:00', 'Online', 'Design Studio Live', 24, 'ALL', 1, '2026-12-01 00:00:00', '2027-02-28 23:59:59', '2027-02-15 23:59:59', 1, 'Open'),
(8, 'CS401-F26-A', 8, 1, 'Fall 2026', 'A', 'Mon / Wed 10:00 - 11:30', 'Offline', 'Block A - Seminar 4', 15, 'B.Tech CS', 5, '2026-08-01 00:00:00', '2026-10-15 23:59:59', '2026-10-01 23:59:59', 0, 'Closed');

-- 9. Sample Reservations (Offering 3 has 1 confirmed of 2 -> 1 seat left; Offering 4 has 2 confirmed of 2 -> Full with 1 waitlisted)
INSERT INTO reservations (id, reservation_code, student_id, offering_id, status, active_key, reserved_at) VALUES
(1, 'RES-2026-0001', 4, 3, 'Confirmed', '4:3', '2026-12-10 10:15:00'),
(2, 'RES-2026-0002', 1, 4, 'Confirmed', '1:4', '2026-12-11 09:30:00'),
(3, 'RES-2026-0003', 4, 4, 'Confirmed', '4:4', '2026-12-11 11:45:00'),
(4, 'RES-2026-0004', 3, 4, 'Waitlisted', '3:4', '2026-12-12 14:20:00');

-- 10. Sample Waitlist Entry
INSERT INTO waitlist_entries (id, reservation_id, student_id, offering_id, queue_position, status, joined_at) VALUES
(1, 4, 3, 4, 1, 'Waiting', '2026-12-12 14:20:00');

-- 11. Sample Notifications
INSERT INTO notifications (user_id, title, message, type, is_read, related_entity_type, related_entity_id) VALUES
(4, 'Reservation Confirmed', 'Your seat in DS204 (Spring 2027 - Section A) has been confirmed. Code: RES-2026-0002.', 'reservation', 0, 'reservation', 2),
(6, 'Added to Waitlist', 'DS204 (Spring 2027 - Section A) is currently full. You are #1 on the waitlist.', 'waitlist', 0, 'reservation', 4),
(7, 'Reservation Confirmed', 'Your seat in CS301 (Spring 2027 - Section A) has been confirmed. Code: RES-2026-0001.', 'reservation', 1, 'reservation', 1);

-- 12. Sample Audit Logs
INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details, ip_address) VALUES
(1, 'SYSTEM_SEED', 'system', NULL, 'Initialized synthetic academic catalogue, users, and offerings.', '127.0.0.1'),
(4, 'RESERVATION_CONFIRMED', 'reservation', 2, 'Student STU-2026-001 confirmed seat in DS204-S27-A.', '127.0.0.1'),
(6, 'WAITLIST_JOINED', 'reservation', 4, 'Student STU-2026-003 joined waitlist #1 for DS204-S27-A.', '127.0.0.1');
