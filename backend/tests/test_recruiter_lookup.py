import httpx
import pytest

from app.services import recruiter_lookup as lookup
from app.api import saved_jobs


class FakeClient:
    requests = []
    robots_text = "User-agent: *\nAllow: /\n"
    page_body = "<html><body>careers@example.com jane.doe@example.com support@example.com noreply@example.com</body></html>"

    def __init__(self, *args, **kwargs):
        self.requests = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return None

    async def get(self, url, follow_redirects=False):
        self.requests.append(url)
        FakeClient.requests.append(url)
        if url.endswith("/robots.txt"):
            return httpx.Response(200, text=FakeClient.robots_text, request=httpx.Request("GET", url))
        return httpx.Response(200, text=FakeClient.page_body, request=httpx.Request("GET", url))


@pytest.fixture(autouse=True)
def reset_lookup(monkeypatch):
    lookup._CACHE.clear()
    lookup._HOST_LAST_REQUEST.clear()
    FakeClient.requests = []
    monkeypatch.setattr(lookup.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(lookup, "_MIN_HOST_INTERVAL", 0)
    async def public_dns(_host):
        return None
    monkeypatch.setattr(lookup, "_public_dns", public_dns)


@pytest.mark.asyncio
async def test_finds_only_written_allowed_emails_with_source_and_date():
    result = await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/role")
    assert {item["email"] for item in result["items"]} == {"careers@example.com", "jane.doe@example.com"}
    assert result["items"][0]["label"] in {"recruiting inbox", "named person"}
    assert all(item["source_url"].startswith("https://google.com/") for item in result["items"])
    assert all(item["fetched_at"] == result["fetched_at"] for item in result["items"])


@pytest.mark.asyncio
async def test_respects_robots_and_caps_content_pages_at_five():
    FakeClient.robots_text = "User-agent: *\nDisallow: /contact\n"
    await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/role")
    page_requests = [url for url in FakeClient.requests if not url.endswith("/robots.txt")]
    assert len(page_requests) <= 5
    assert not any(url.removeprefix("https://google.com") in {"/contact", "/contact-us"} for url in page_requests)


@pytest.mark.asyncio
async def test_rejects_redirect_outside_company_domain():
    class RedirectClient(FakeClient):
        async def get(self, url, follow_redirects=False):
            return httpx.Response(302, headers={"location": "https://127.0.0.1/private"}, request=httpx.Request("GET", url))

    monkeypatch = pytest.MonkeyPatch()
    monkeypatch.setattr(lookup.httpx, "AsyncClient", RedirectClient)
    try:
        with pytest.raises(ValueError):
            await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/redirect")
    finally:
        monkeypatch.undo()


@pytest.mark.asyncio
async def test_blocks_private_dns_resolution():
    async def private_dns(_host):
        raise ValueError("Private or reserved IP addresses are blocked.")

    lookup._public_dns = private_dns
    with pytest.raises(ValueError, match="Private or reserved"):
        await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/role")


@pytest.mark.asyncio
async def test_caches_empty_results():
    FakeClient.page_body = "<html><body>No contact address.</body></html>"
    first = await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/empty")
    count = len(FakeClient.requests)
    second = await lookup.find_recruiter_contacts("Google", "https://google.com/jobs/empty")
    assert first["items"] == second["items"] == []
    assert len(FakeClient.requests) == count


def test_manual_contact_is_saved_with_added_by_you_source(monkeypatch):
    captured = {}

    class Repository:
        def list_saved_jobs(self, _user_id):
            return []

        def upsert_saved_job(self, _user_id, item):
            captured.update(item)
            return item

    monkeypatch.setattr(saved_jobs, "get_repository", lambda: Repository())
    result = saved_jobs.confirm_recruiter_contact(
        saved_jobs.ConfirmRecruiterContactRequest(
            job_key="job-key",
            external_id="job-id",
            company_name="Google",
            job_title="Engineer",
            application_url="https://google.com/jobs/role",
            email="person@example.com",
            label="manually entered",
            manually_entered=True,
        ),
        {"id": 7},
    )
    assert result["recruiter_contact"]["source"] == "added_by_you"
    assert result["recruiter_contact"]["email"] == "person@example.com"
