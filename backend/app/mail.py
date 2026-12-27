import os
import smtplib
import ssl
from email.message import EmailMessage


def send_signup_code(recipient: str, code: str) -> None:
    mode = os.getenv("BKX_MAIL_MODE", "disabled")
    message = EmailMessage()
    message["To"] = recipient
    message["Subject"] = "Mã xác minh BKX"
    message.set_content(f"Mã xác minh BKX của bạn là {code}. Mã hết hạn sau 5 phút.")

    if mode == "mailpit" and os.getenv("BKX_ENV") == "development":
        message["From"] = "bkx@localhost"
        with smtplib.SMTP("mailpit", 1025, timeout=5) as client:
            client.send_message(message)
        return

    host = os.getenv("BKX_SMTP_HOST")
    sender = os.getenv("BKX_SMTP_FROM")
    if mode != "smtp" or not host or not sender:
        raise RuntimeError("Mail delivery is disabled")

    message["From"] = sender
    with smtplib.SMTP(host, int(os.getenv("BKX_SMTP_PORT", "587")), timeout=5) as client:
        client.starttls(context=ssl.create_default_context())
        username = os.getenv("BKX_SMTP_USER")
        if username:
            client.login(username, os.environ["BKX_SMTP_PASSWORD"])
        client.send_message(message)
