"""Unit, API, concurrency, and rollback tests for Phase 7 waitlists, promotion, and notifications."""

import os
import sys
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app, db
from app.models import (
    Category,
    Coordinator,
    Course,
    CourseOffering,
    Notification,
    Reservation,
    Student,
    StudentCompletedCourse,
    User,
    WaitlistEntry,
)
from app.models.base import utc_now
from app.services.reservation_service import cancel_reservation
from app.services.waitlist_service import join_waitlist


class WaitlistAndNotificationTestCase(unittest.TestCase):
    """Covers waitlist join, FIFO ordering, leave, auto-promotion, skipping ineligible, and notifications."""

    def setUp(self):
        self.app = create_app("testing")
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()
        self.client = self.app.test_client()

        self.admin_user = User(email="admin@wl.edu", full_name="Admin WL", role="admin")
        self.admin_user.set_password("AdminPass1!")
        self.coord_user = User(email="coord@wl.edu", full_name="Coord WL", role="coordinator")
        self.coord_user.set_password("CoordPass1!")
        self.other_coord_user = User(email="coord2@wl.edu", full_name="Other Coord", role="coordinator")
        self.other_coord_user.set_password("CoordPass1!")

        self.students_users = []
        for idx in range(1, 5):
            u = User(email=f"stu{idx}@wl.edu", full_name=f"Student {idx}", role="student")
            u.set_password("StudentPass1!")
            self.students_users.append(u)

        db.session.add_all([self.admin_user, self.coord_user, self.other_coord_user, *self.students_users])
        db.session.flush()

        self.coord = Coordinator(user_id=self.coord_user.id, employee_id="EMP-WL1", department="CS")
        self.other_coord = Coordinator(user_id=self.other_coord_user.id, employee_id="EMP-WL2", department="AI")
        self.students = [
            Student(user_id=u.id, student_number=f"STU-WL-{idx}", programme="B.Tech CS", semester=4)
            for idx, u in enumerate(self.students_users, start=1)
        ]
        self.cat = Category(name="Computer Science", slug="cs-wl")
        db.session.add_all([self.coord, self.other_coord, *self.students, self.cat])
        db.session.flush()

        self.cs101 = Course(
            course_code="CS101",
            title="Intro CS",
            description="Foundational programming.",
            category_id=self.cat.id,
            credits=4,
            instructor_name="Dr. Rivera",
        )
        self.cs301 = Course(
            course_code="CS301",
            title="Database Systems",
            description="Transactions and indexing.",
            category_id=self.cat.id,
            credits=4,
            instructor_name="Dr. Rostova",
        )
        self.cs301.prerequisites.append(self.cs101)
        db.session.add_all([self.cs101, self.cs301])
        db.session.flush()

        # All 4 students completed CS101 initially
        for stu in self.students:
            db.session.add(
                StudentCompletedCourse(
                    student_id=stu.id,
                    course_id=self.cs101.id,
                    term_completed="Fall 2026",
                    grade="A",
                )
            )

        now = utc_now()
        self.offering = CourseOffering(
            offering_code="CS301-S27-A",
            course_id=self.cs301.id,
            coordinator_id=self.coord.id,
            term="Spring 2027",
            section="A",
            schedule="Mon/Wed 10:00",
            mode="Online",
            location="Zoom",
            capacity=1,
            eligible_programmes="B.Tech CS",
            min_semester=3,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            cancellation_deadline=now + timedelta(days=10),
            waitlist_enabled=True,
            status="Open",
        )
        self.offering_no_wl = CourseOffering(
            offering_code="CS101-S27-B",
            course_id=self.cs101.id,
            coordinator_id=self.coord.id,
            term="Spring 2027",
            section="B",
            schedule="Tue 10:00",
            mode="Online",
            location="Zoom 2",
            capacity=1,
            eligible_programmes="ALL",
            min_semester=1,
            registration_start=now - timedelta(days=2),
            registration_end=now + timedelta(days=20),
            waitlist_enabled=False,
            status="Open",
        )
        db.session.add_all([self.offering, self.offering_no_wl])
        db.session.commit()

        self.admin_token = self._login("admin@wl.edu", "AdminPass1!")
        self.coord_token = self._login("coord@wl.edu", "CoordPass1!")
        self.other_coord_token = self._login("coord2@wl.edu", "CoordPass1!")
        self.stu_tokens = [self._login(f"stu{i}@wl.edu", "StudentPass1!") for i in range(1, 5)]

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _login(self, email: str, password: str) -> str:
        return self.client.post("/api/auth/login", json={"email": email, "password": password}).get_json()["data"]["access_token"]

    def _auth(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def test_join_waitlist_fifo_ordering_and_duplicate_prevention(self):
        # Cannot join waitlist while seats are available
        early_wl = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[0]),
        )
        self.assertEqual(early_wl.status_code, 409)
        self.assertEqual(early_wl.get_json()["code"], "SEATS_AVAILABLE")

        # Stu1 reserves the 1 available seat
        r1 = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[0]),
        )
        self.assertEqual(r1.status_code, 201)

        # Stu1 cannot also join waitlist for same offering
        dup_confirmed = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[0]),
        )
        self.assertEqual(dup_confirmed.status_code, 409)
        self.assertEqual(dup_confirmed.get_json()["code"], "DUPLICATE_RESERVATION")

        # Stu2 joins via POST /api/waitlist -> position 1
        wl2 = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[1]),
        )
        self.assertEqual(wl2.status_code, 201)
        self.assertEqual(wl2.get_json()["data"]["waitlist_entry"]["queue_position"], 1)

        # Stu3 joins via POST /api/reservations with join_waitlist=True -> position 2
        wl3 = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering.id, "join_waitlist": True},
            headers=self._auth(self.stu_tokens[2]),
        )
        self.assertEqual(wl3.status_code, 201)
        self.assertEqual(wl3.get_json()["data"]["reservation"]["status"], "Waitlisted")
        self.assertEqual(wl3.get_json()["data"]["reservation"]["waitlist_position"], 2)

        # Stu4 joins -> position 3
        wl4 = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[3]),
        )
        self.assertEqual(wl4.status_code, 201)
        self.assertEqual(wl4.get_json()["data"]["waitlist_entry"]["queue_position"], 3)

        # Duplicate waitlist entry blocked for Stu2
        dup_wl = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[1]),
        )
        self.assertEqual(dup_wl.status_code, 409)
        self.assertEqual(dup_wl.get_json()["code"], "DUPLICATE_RESERVATION")

        # Waitlist disabled offering rejects waitlist join
        self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering_no_wl.id},
            headers=self._auth(self.stu_tokens[0]),
        )
        disabled = self.client.post(
            "/api/waitlist",
            json={"offering_id": self.offering_no_wl.id},
            headers=self._auth(self.stu_tokens[1]),
        )
        self.assertEqual(disabled.status_code, 409)
        self.assertEqual(disabled.get_json()["code"], "WAITLIST_DISABLED")

        # Staff views FIFO waitlist; other coordinator forbidden; student forbidden
        self.assertEqual(
            self.client.get(
                f"/api/waitlist/offering/{self.offering.id}",
                headers=self._auth(self.stu_tokens[0]),
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/api/waitlist/offering/{self.offering.id}",
                headers=self._auth(self.other_coord_token),
            ).status_code,
            403,
        )
        coord_view = self.client.get(
            f"/api/waitlist/offering/{self.offering.id}",
            headers=self._auth(self.coord_token),
        )
        self.assertEqual(coord_view.status_code, 200)
        positions = [(e["student_number"], e["queue_position"]) for e in coord_view.get_json()["data"]["items"]]
        self.assertEqual(positions, [("STU-WL-2", 1), ("STU-WL-3", 2), ("STU-WL-4", 3)])

    def test_leave_waitlist_compacts_positions_and_notifies(self):
        self.client.post("/api/reservations", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[0]))
        wl2 = self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[1])).get_json()["data"]["waitlist_entry"]
        wl3 = self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[2])).get_json()["data"]["waitlist_entry"]
        wl4 = self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[3])).get_json()["data"]["waitlist_entry"]

        # Unauthorized student cannot remove wl3
        self.assertEqual(
            self.client.delete(f"/api/waitlist/{wl3['id']}", headers=self._auth(self.stu_tokens[1])).status_code,
            403,
        )

        # Stu3 (#2) leaves waitlist
        left = self.client.delete(f"/api/waitlist/{wl3['id']}", headers=self._auth(self.stu_tokens[2]))
        self.assertEqual(left.status_code, 200)
        self.assertEqual(left.get_json()["data"]["waitlist_entry"]["status"], "Cancelled")

        # Duplicate leave blocked
        self.assertEqual(
            self.client.delete(f"/api/waitlist/{wl3['id']}", headers=self._auth(self.stu_tokens[2])).status_code,
            409,
        )

        # Stu4 moves from #3 to #2
        my_wl4 = self.client.get("/api/waitlist/my", headers=self._auth(self.stu_tokens[3])).get_json()["data"]["items"]
        self.assertEqual(my_wl4[0]["queue_position"], 2)

        # Stu4 received Waitlist Position Updated notification
        notifs4 = self.client.get("/api/notifications", headers=self._auth(self.stu_tokens[3])).get_json()["data"]["items"]
        self.assertTrue(any("Waitlist Position Updated" in n["title"] and "#3 to #2" in n["message"] for n in notifs4))
        self.assertEqual(wl2["queue_position"], 1)

    def test_automatic_promotion_and_skipping_ineligible_waitlisted_student(self):
        # Stu1 confirms; Stu2 (#1), Stu3 (#2), Stu4 (#3) join waitlist
        res1 = self.client.post("/api/reservations", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[0])).get_json()["data"]["reservation"]
        self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[1]))
        self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[2]))
        self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[3]))

        # Make Stu2 (#1) ineligible before Stu1 cancels (remove completed prerequisite CS101)
        StudentCompletedCourse.query.filter_by(student_id=self.students[1].id, course_id=self.cs101.id).delete()
        db.session.commit()

        # Stu1 cancels -> Stu2 skipped (Expired/Rejected), Stu3 (#2) promoted to Confirmed, Stu4 moves to #1
        cancelled = self.client.patch(f"/api/reservations/{res1['id']}/cancel", headers=self._auth(self.stu_tokens[0]))
        self.assertEqual(cancelled.status_code, 200)

        # Verify offering still has exactly 1 Confirmed seat (capacity=1, never exceeded)
        off_detail = self.client.get(f"/api/offerings/{self.offering.id}").get_json()["data"]["offering"]
        self.assertEqual(off_detail["confirmed_count"], 1)
        self.assertEqual(off_detail["available_seats"], 0)
        self.assertEqual(off_detail["waitlisted_count"], 1)

        # Stu2 waitlist entry is Expired and reservation Rejected
        stu2_wl = self.client.get("/api/waitlist/my", headers=self._auth(self.stu_tokens[1])).get_json()["data"]["items"][0]
        self.assertEqual(stu2_wl["status"], "Expired")
        stu2_res = self.client.get("/api/reservations/my", headers=self._auth(self.stu_tokens[1])).get_json()["data"]["items"][0]
        self.assertEqual(stu2_res["status"], "Rejected")

        # Stu3 is now Confirmed and Promoted
        stu3_res = self.client.get("/api/reservations/my", headers=self._auth(self.stu_tokens[2])).get_json()["data"]["items"][0]
        self.assertEqual(stu3_res["status"], "Confirmed")
        stu3_wl = self.client.get("/api/waitlist/my", headers=self._auth(self.stu_tokens[2])).get_json()["data"]["items"][0]
        self.assertEqual(stu3_wl["status"], "Promoted")

        # Stu4 moved up to position 1
        stu4_wl = self.client.get("/api/waitlist/my", headers=self._auth(self.stu_tokens[3])).get_json()["data"]["items"][0]
        self.assertEqual(stu4_wl["queue_position"], 1)

        # Notifications check: Stu3 has promotion notification, Stu2 has eligibility expired notification
        notifs3 = self.client.get("/api/notifications", headers=self._auth(self.stu_tokens[2])).get_json()["data"]["items"]
        self.assertTrue(any(n["type"] == "promotion" for n in notifs3))
        notifs2 = self.client.get("/api/notifications", headers=self._auth(self.stu_tokens[1])).get_json()["data"]["items"]
        self.assertTrue(any("Eligibility Expired" in n["title"] for n in notifs2))

    def test_notifications_unread_count_and_mark_read_apis(self):
        # Stu1 confirms reservation -> receives 1 unread notification
        self.client.post("/api/reservations", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[0]))
        # Stu2 joins waitlist -> receives 1 unread notification
        self.client.post("/api/waitlist", json={"offering_id": self.offering.id}, headers=self._auth(self.stu_tokens[1]))

        cnt1 = self.client.get("/api/notifications/unread-count", headers=self._auth(self.stu_tokens[0]))
        self.assertEqual(cnt1.status_code, 200)
        self.assertEqual(cnt1.get_json()["data"]["unread_count"], 1)

        list1 = self.client.get("/api/notifications?unread_only=true", headers=self._auth(self.stu_tokens[0])).get_json()["data"]
        notif1_id = list1["items"][0]["id"]

        # Stu2 cannot mark Stu1's notification read
        self.assertEqual(
            self.client.patch(f"/api/notifications/{notif1_id}/read", headers=self._auth(self.stu_tokens[1])).status_code,
            403,
        )

        # Stu1 marks single notification read
        read_one = self.client.patch(f"/api/notifications/{notif1_id}/read", headers=self._auth(self.stu_tokens[0]))
        self.assertEqual(read_one.status_code, 200)
        self.assertTrue(read_one.get_json()["data"]["notification"]["is_read"])
        self.assertEqual(
            self.client.get("/api/notifications/unread-count", headers=self._auth(self.stu_tokens[0])).get_json()["data"]["unread_count"],
            0,
        )

        # Stu2 marks all read
        read_all = self.client.patch("/api/notifications/read-all", headers=self._auth(self.stu_tokens[1]))
        self.assertEqual(read_all.status_code, 200)
        self.assertEqual(read_all.get_json()["data"]["updated_count"], 1)
        self.assertEqual(read_all.get_json()["data"]["unread_count"], 0)

    def test_waitlist_and_promotion_transaction_rollback(self):
        res1 = self.client.post(
            "/api/reservations",
            json={"offering_id": self.offering.id},
            headers=self._auth(self.stu_tokens[0]),
        ).get_json()["data"]["reservation"]

        # Rollback on join_waitlist failure
        res_before = Reservation.query.count()
        wl_before = WaitlistEntry.query.count()
        notif_before = Notification.query.count()
        with patch("app.services.waitlist_service.record_audit_log", side_effect=RuntimeError("Join failure")):
            with self.assertRaises(RuntimeError):
                join_waitlist(self.students_users[1], {"offering_id": self.offering.id})
        self.assertEqual(Reservation.query.count(), res_before)
        self.assertEqual(WaitlistEntry.query.count(), wl_before)
        self.assertEqual(Notification.query.count(), notif_before)

        # Join cleanly, then rollback during cancel+promote
        join_waitlist(self.students_users[1], {"offering_id": self.offering.id})
        with patch("app.services.waitlist_service.create_notification", side_effect=RuntimeError("Promote failure")):
            with self.assertRaises(RuntimeError):
                cancel_reservation(self.students_users[0], res1["id"])
        # Res1 stays Confirmed and Stu2 stays Waiting
        self.assertEqual(db.session.get(Reservation, res1["id"]).status, "Confirmed")
        self.assertEqual(WaitlistEntry.query.filter_by(status="Waiting").count(), 1)


class ConcurrencyWaitlistTestCase(unittest.TestCase):
    """Tests simultaneous cancellations and promotion safety."""

    def setUp(self):
        fd, self.db_path = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        self.app = create_app("testing", {"SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.db_path}"})
        with self.app.app_context():
            db.create_all()
            users = []
            for idx in range(1, 5):
                u = User(email=f"c{idx}@wl.edu", full_name=f"Concurrent {idx}", role="student")
                u.set_password("RacePass1!")
                users.append(u)
            cat = Category(name="Concurrency WL", slug="conc-wl")
            db.session.add_all([*users, cat])
            db.session.flush()

            students = [
                Student(user_id=u.id, student_number=f"STU-C-{idx}", programme="B.Tech CS", semester=4)
                for idx, u in enumerate(users, start=1)
            ]
            course = Course(
                course_code="CS490",
                title="Parallel Systems",
                description="Locking and queues.",
                category_id=cat.id,
                credits=3,
                instructor_name="Prof. Lock",
            )
            db.session.add_all([*students, course])
            db.session.flush()

            now = utc_now()
            offering = CourseOffering(
                offering_code="CS490-S27-A",
                course_id=course.id,
                term="Spring 2027",
                section="A",
                schedule="Mon 14:00",
                mode="Online",
                location="Lab",
                capacity=2,
                eligible_programmes="ALL",
                min_semester=1,
                registration_start=now - timedelta(days=1),
                registration_end=now + timedelta(days=10),
                cancellation_deadline=now + timedelta(days=5),
                waitlist_enabled=True,
                status="Open",
            )
            db.session.add(offering)
            db.session.commit()
            self.offering_id = offering.id

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def test_concurrent_cancellations_do_not_double_promote_single_waitlisted_student(self):
        c = self.app.test_client()
        tokens = [
            c.post("/api/auth/login", json={"email": f"c{i}@wl.edu", "password": "RacePass1!"}).get_json()["data"]["access_token"]
            for i in range(1, 4)
        ]
        # Stu1 & Stu2 confirm capacity=2; ONLY Stu3 joins waitlist
        r1 = c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[0]}"}).get_json()["data"]["reservation"]
        r2 = c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[1]}"}).get_json()["data"]["reservation"]
        c.post("/api/waitlist", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[2]}"})

        barrier = threading.Barrier(2)

        def cancel_one(token: str, res_id: int):
            client = self.app.test_client()
            barrier.wait()
            return client.patch(
                f"/api/reservations/{res_id}/cancel",
                headers={"Authorization": f"Bearer {token}"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(cancel_one, tokens[0], r1["id"])
            f2 = pool.submit(cancel_one, tokens[1], r2["id"])
            resp1, resp2 = f1.result(), f2.result()

        self.assertEqual(resp1.status_code, 200)
        self.assertEqual(resp2.status_code, 200)

        with self.app.app_context():
            confirmed = Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count()
            promoted = WaitlistEntry.query.filter_by(offering_id=self.offering_id, status="Promoted").count()
            waiting = WaitlistEntry.query.filter_by(offering_id=self.offering_id, status="Waiting").count()
            self.assertEqual(confirmed, 1)
            self.assertEqual(promoted, 1)
            self.assertEqual(waiting, 0)

    def test_concurrent_cancel_and_reserve_respects_fifo_and_capacity(self):
        c = self.app.test_client()
        tokens = [
            c.post("/api/auth/login", json={"email": f"c{i}@wl.edu", "password": "RacePass1!"}).get_json()["data"]["access_token"]
            for i in range(1, 5)
        ]
        # Stu1 & Stu2 fill capacity=2; Stu3 joins waitlist #1
        r1 = c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[0]}"}).get_json()["data"]["reservation"]
        c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[1]}"})
        wl3 = c.post("/api/waitlist", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[2]}"}).get_json()["data"]["waitlist_entry"]

        barrier = threading.Barrier(2)

        def do_cancel():
            barrier.wait()
            return self.app.test_client().patch(
                f"/api/reservations/{r1['id']}/cancel",
                headers={"Authorization": f"Bearer {tokens[0]}"},
            )

        def do_reserve():
            barrier.wait()
            return self.app.test_client().post(
                "/api/reservations",
                json={"offering_id": self.offering_id},
                headers={"Authorization": f"Bearer {tokens[3]}"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            fc = pool.submit(do_cancel)
            fr = pool.submit(do_reserve)
            rc, rr = fc.result(), fr.result()

        self.assertEqual(rc.status_code, 200)
        # Either cancel ran first (Stu3 promoted -> Stu4 gets 409 COURSE_FULL) OR reserve ran first (409 COURSE_FULL -> cancel promotes Stu3)
        self.assertEqual(rr.status_code, 409)
        self.assertEqual(rr.get_json()["code"], "COURSE_FULL")

        with self.app.app_context():
            confirmed = Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count()
            self.assertEqual(confirmed, 2)
            self.assertEqual(db.session.get(WaitlistEntry, wl3["id"]).status, "Promoted")

    def test_two_concurrent_cancellations_of_same_reservation_promote_only_once(self):
        c = self.app.test_client()
        tokens = [
            c.post("/api/auth/login", json={"email": f"c{i}@wl.edu", "password": "RacePass1!"}).get_json()["data"]["access_token"]
            for i in range(1, 5)
        ]
        # Stu1 & Stu2 confirm capacity=2; Stu3 (#1) and Stu4 (#2) join waitlist
        r1 = c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[0]}"}).get_json()["data"]["reservation"]
        c.post("/api/reservations", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[1]}"})
        wl3 = c.post("/api/waitlist", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[2]}"}).get_json()["data"]["waitlist_entry"]
        wl4 = c.post("/api/waitlist", json={"offering_id": self.offering_id}, headers={"Authorization": f"Bearer {tokens[3]}"}).get_json()["data"]["waitlist_entry"]

        barrier = threading.Barrier(2)

        def cancel_same():
            barrier.wait()
            return self.app.test_client().patch(
                f"/api/reservations/{r1['id']}/cancel",
                headers={"Authorization": f"Bearer {tokens[0]}"},
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(cancel_same)
            f2 = pool.submit(cancel_same)
            ra, rb = f1.result(), f2.result()

        self.assertEqual(sorted([ra.status_code, rb.status_code]), [200, 409])

        with self.app.app_context():
            self.assertEqual(Reservation.query.filter_by(offering_id=self.offering_id, status="Confirmed").count(), 2)
            self.assertEqual(db.session.get(WaitlistEntry, wl3["id"]).status, "Promoted")
            entry4 = db.session.get(WaitlistEntry, wl4["id"])
            self.assertEqual(entry4.status, "Waiting")
            self.assertEqual(entry4.queue_position, 1)


if __name__ == "__main__":
    unittest.main()
