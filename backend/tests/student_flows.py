"""Run inside a disposable development backend with the Mailpit profile enabled."""

import http.cookiejar
import io
import json
import os
import re
import time
import unittest
import urllib.error
import urllib.request
import uuid
from datetime import timedelta

from PIL import Image
from sqlalchemy.orm import Session

from app.auth import now
from app.db import engine
from app.models import SignupCode

PASSWORD = "integration-test-password"


class Client:
    def __init__(self):
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(self, path, payload=None, method="GET"):
        headers = {}
        if isinstance(payload, dict):
            payload = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        elif payload is not None:
            headers["Content-Type"] = "application/octet-stream"
        request = urllib.request.Request(
            f"http://127.0.0.1:8000{path}", payload, headers, method=method
        )
        try:
            response = self.opener.open(request, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read()
            if body and response.headers.get_content_type() == "application/json":
                body = json.loads(body)
            return response.status, body


def get_code(email):
    for _ in range(25):
        with urllib.request.urlopen("http://mailpit:8025/api/v1/messages", timeout=4) as response:
            messages = json.load(response)["messages"]
        for message in messages:
            if any(recipient["Address"] == email for recipient in message["To"]):
                with urllib.request.urlopen(f"http://mailpit:8025/api/v1/message/{message['ID']}", timeout=4) as response:
                    saved = json.load(response)
                return re.search(r"\b[0-9]{6}\b", saved["Text"])[0]
        time.sleep(0.2)
    raise AssertionError("Mailpit did not receive a code")


class StudentFlows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.getenv("BKX_ENV") != "development" or os.getenv("BKX_MAIL_MODE") != "mailpit":
            raise unittest.SkipTest("Use a disposable development stack with Mailpit.")

    def checked(self, client, path, method, payload, expected):
        status, result = client.call(path, payload, method)
        self.assertEqual(status, expected, (path, result))
        return result

    def email(self, domain):
        return f"test-{uuid.uuid4().hex[:12]}@{domain}"

    def send(self, client, email):
        result = self.checked(client, "/auth/send", "POST", {"email": email}, 202)
        self.assertNotIn("code", result)
        self.assertNotIn(email, result["masked_email"])
        return get_code(email)

    def signup(self, domain, school):
        client, email = Client(), self.email(domain)
        code = self.send(client, email)
        response = self.checked(client, "/auth/verify", "POST", {"email": email, "code": code}, 200)
        body = {"email": email, "password": PASSWORD, "grant": response["grant"]}
        self.assertEqual(self.checked(client, "/auth/finish", "POST", body, 201)["school"], school)
        self.checked(client, "/auth/finish", "POST", body, 400)
        self.checked(client, "/auth/verify", "POST", {"email": email, "code": code}, 400)
        return client, email

    def test_expired_wrong_locked_and_replaced_codes(self):
        client, email = Client(), self.email("sis.hust.edu.vn")
        self.checked(client, "/auth/send", "POST", {"email": email + ".example.org"}, 422)
        code = self.send(client, email)
        self.checked(client, "/auth/send", "POST", {"email": email}, 429)
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            self.checked(client, "/auth/verify", "POST", {"email": email, "code": wrong}, 400)
        self.checked(client, "/auth/verify", "POST", {"email": email, "code": code}, 429)

        with Session(engine) as db:
            challenge = db.get(SignupCode, email)
            self.assertNotEqual(challenge.digest, code)
            challenge.expires_at = now() - timedelta(seconds=1)
            db.commit()
        self.checked(client, "/auth/verify", "POST", {"email": email, "code": code}, 400)
        replacement = self.send(client, email)
        self.assertNotEqual(replacement, code)
        self.checked(client, "/auth/verify", "POST", {"email": email, "code": code}, 400)
        self.checked(client, "/auth/verify", "POST", {"email": email, "code": replacement}, 200)

    def test_profiles_filters_photos_and_connections(self):
        self.checked(Client(), "/discover", "POST", {}, 401)
        owner, owner_email = self.signup("st.huce.edu.vn", "HUCE")
        hust, _ = self.signup("sis.hust.edu.vn", "HUST")
        neu, _ = self.signup("st.neu.edu.vn", "NEU")
        suffix = uuid.uuid4().hex[:6]
        own_name, hust_name, neu_name = [f"{school} {suffix}" for school in ("HUCE", "HUST", "NEU")]
        self.checked(owner, "/discover", "POST", {}, 403)
        self.checked(owner, "/profile", "PUT", {"name": own_name, "birth": "2018-01-01"}, 422)
        self.checked(owner, "/profile", "PUT", {"name": own_name, "birth": "2000-01-01", "school": "NEU"}, 422)
        self.checked(owner, "/profile", "PUT", {"name": own_name, "birth": "2000-01-01"}, 200)
        self.checked(hust, "/profile", "PUT", {
            "name": hust_name, "birth": "2000-01-01", "gender": "Nữ", "interests": ["Đọc sách"],
            "smoking": "Không", "children": "Chưa có", "wantChildren": "Chưa chắc", "height": 160,
        }, 200)
        self.checked(neu, "/profile", "PUT", {
            "name": neu_name, "birth": "2002-01-01", "gender": "Nam", "interests": ["Cà phê"], "height": 175,
        }, 200)

        body = {"schools": ["HUST", "NEU"], "interests": ["Đọc sách", "Cà phê"], "limit": 1}
        page = self.checked(owner, "/discover", "POST", body, 200)
        names = {item["name"] for item in page["items"]}
        while page["next"] is not None:
            page = self.checked(owner, "/discover", "POST", {**body, "after": page["next"]}, 200)
            names.update(item["name"] for item in page["items"])
        self.assertTrue({hust_name, neu_name}.issubset(names))
        self.assertNotIn(own_name, names)

        filtered = self.checked(owner, "/discover", "POST", {
            **body, "limit": 30, "gender": ["Nữ", "Nam"], "smoking": ["Không"], "children": ["Chưa có"],
            "wantChildren": ["Chưa chắc"], "minHeight": 158, "maxHeight": 165, "origin": "HUCE", "distance": 0.3,
        }, 200)["items"]
        self.assertNotIn(neu_name, [item["name"] for item in filtered])
        target = next(item for item in filtered if item["name"] == hust_name)
        self.assertEqual((target["school"], target["verified"]), ("HUST", True))
        detail = self.checked(owner, f"/profiles/{target['id']}", "GET", None, 200)
        self.assertEqual(detail, target)
        self.checked(Client(), f"/profiles/{target['id']}", "GET", None, 401)
        for field in ("email", "birth", "lookingFor", "latitude"):
            self.assertNotIn(field, target)

        image = Image.new("RGB", (20, 20), "red")
        exif = image.getexif()
        exif[270] = "Metadata from the original file"
        encoded = io.BytesIO()
        image.save(encoded, "JPEG", exif=exif)
        self.checked(hust, "/profile/photo", "PUT", encoded.getvalue(), 204)
        cleaned = self.checked(owner, f"/profiles/{target['id']}/photo", "GET", None, 200)
        with Image.open(io.BytesIO(cleaned)) as public:
            self.assertFalse(public.getexif())
        self.checked(hust, "/profile/photo", "DELETE", None, 204)
        self.checked(owner, f"/profiles/{target['id']}/photo", "GET", None, 404)

        back = self.checked(hust, "/discover", "POST", {"schools": ["HUCE"], "limit": 30}, 200)["items"]
        origin_id = next(profile["id"] for profile in back if profile["name"] == own_name)
        self.checked(owner, f"/profiles/{target['id']}/reaction", "PUT", {"liked": True}, 204)
        self.checked(hust, f"/profiles/{origin_id}/reaction", "PUT", {"liked": True}, 204)
        connections = self.checked(owner, "/connections", "GET", None, 200)
        self.assertIn(hust_name, [item["name"] for item in connections["items"]])
        self.checked(owner, "/auth/logout", "POST", None, 204)
        self.checked(owner, "/auth/session", "GET", None, 401)
        self.checked(owner, "/auth/login", "POST", {"email": owner_email, "password": PASSWORD}, 200)


if __name__ == "__main__":
    if os.getenv("BKX_ENV") != "development" or os.getenv("BKX_MAIL_MODE") != "mailpit":
        raise SystemExit("Use a disposable development stack with Mailpit.")
    unittest.main()

