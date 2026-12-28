from app.tasks.celery_app import celery_app
from app.tasks.job_scraping_tasks import (
    scrape_all_companies,
    scrape_single_company,
    generate_matches_for_all_users,
    cleanup_old_jobs
)

__all__ = [
    'celery_app',
    'scrape_all_companies',
    'scrape_single_company',
    'generate_matches_for_all_users',
    'cleanup_old_jobs'
]
