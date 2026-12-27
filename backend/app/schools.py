import json
import os

VERIFIED_DOMAINS = {
    "sis.hust.edu.vn": "HUST",
    "st.huce.edu.vn": "HUCE",
    "st.neu.edu.vn": "NEU",
}


def enabled_domains() -> dict[str, str]:
    configured = os.getenv("BKX_STUDENT_DOMAINS")
    if not configured:
        return VERIFIED_DOMAINS.copy()
    domains = json.loads(configured)
    if not isinstance(domains, dict) or any(
        domain not in VERIFIED_DOMAINS or VERIFIED_DOMAINS[domain] != school
        for domain, school in domains.items()
    ):
        raise ValueError("BKX_STUDENT_DOMAINS must be a subset of VERIFIED_DOMAINS")
    return domains
