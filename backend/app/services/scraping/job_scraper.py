"""
Job Scraper - Scrape job postings from company career pages
"""

import time
import requests
from bs4 import BeautifulSoup
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from typing import List, Dict, Optional
from app.core.config import settings


class JobScraper:
    """
    Scrape job postings from various sources
    """
    
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': settings.USER_AGENT
        })
        self.delay = settings.SCRAPING_DELAY
    
    def scrape_company_careers(self, company_name: str, careers_url: str) -> List[Dict]:
        """
        Scrape jobs from a company's career page
        
        Args:
            company_name: Name of the company
            careers_url: URL to career page
            
        Returns:
            List of job dictionaries
        """
        
        jobs = []
        
        try:
            # Try static scraping first (faster)
            response = self.session.get(careers_url, timeout=10)
            
            if response.status_code == 200:
                soup = BeautifulSoup(response.content, 'html.parser')
                jobs = self._parse_job_listings(soup, company_name, careers_url)
            
            # If no jobs found, try dynamic scraping (for JavaScript-heavy sites)
            if not jobs:
                jobs = self._scrape_with_selenium(careers_url, company_name)
            
            time.sleep(self.delay)  # Rate limiting
            
        except Exception as e:
            print(f"Error scraping {company_name}: {e}")
        
        return jobs
    
    def _parse_job_listings(self, soup: BeautifulSoup, company_name: str, base_url: str) -> List[Dict]:
        """
        Parse job listings from BeautifulSoup object
        This is a generic parser - should be customized per company
        """
        
        jobs = []
        
        # Common patterns for job listings
        job_containers = (
            soup.find_all('div', class_=lambda x: x and 'job' in x.lower()) or
            soup.find_all('li', class_=lambda x: x and 'job' in x.lower()) or
            soup.find_all('a', class_=lambda x: x and 'job' in x.lower())
        )
        
        for container in job_containers[:20]:  # Limit to 20 jobs per company
            try:
                job = self._extract_job_details(container, company_name, base_url)
                if job:
                    jobs.append(job)
            except Exception as e:
                print(f"Error parsing job listing: {e}")
                continue
        
        return jobs
    
    def _extract_job_details(self, container, company_name: str, base_url: str) -> Optional[Dict]:
        """Extract job details from a container element"""
        
        job = {
            "company_name": company_name,
            "title": "",
            "description": "",
            "location": "",
            "application_url": base_url,
            "source": base_url
        }
        
        # Extract title
        title_elem = (
            container.find('h2') or
            container.find('h3') or
            container.find('a')
        )
        if title_elem:
            job["title"] = title_elem.get_text(strip=True)
        
        # Extract location
        location_elem = container.find(text=lambda x: x and any(
            city in str(x).lower() for city in ['bangalore', 'mumbai', 'delhi', 'hyderabad', 'pune', 'chennai', 'remote']
        ))
        if location_elem:
            job["location"] = str(location_elem).strip()
        
        # Extract link
        link_elem = container.find('a', href=True)
        if link_elem:
            href = link_elem['href']
            if href.startswith('http'):
                job["application_url"] = href
            else:
                job["application_url"] = base_url.rstrip('/') + '/' + href.lstrip('/')
        
        # Only return if we have at least a title
        return job if job["title"] else None
    
    def _scrape_with_selenium(self, url: str, company_name: str) -> List[Dict]:
        """
        Use Selenium for JavaScript-heavy sites
        """
        
        jobs = []
        
        try:
            # Setup headless Chrome
            chrome_options = Options()
            chrome_options.add_argument('--headless')
            chrome_options.add_argument('--no-sandbox')
            chrome_options.add_argument('--disable-dev-shm-usage')
            chrome_options.add_argument(f'user-agent={settings.USER_AGENT}')
            
            driver = webdriver.Chrome(options=chrome_options)
            driver.get(url)
            
            # Wait for content to load
            WebDriverWait(driver, 10).until(
                EC.presence_of_element_located((By.TAG_NAME, "body"))
            )
            
            # Get page source and parse
            soup = BeautifulSoup(driver.page_source, 'html.parser')
            jobs = self._parse_job_listings(soup, company_name, url)
            
            driver.quit()
            
        except Exception as e:
            print(f"Selenium scraping error: {e}")
        
        return jobs
    
    def scrape_multiple_companies(self, companies: List[Dict]) -> List[Dict]:
        """
        Scrape jobs from multiple companies
        
        Args:
            companies: List of dicts with 'name' and 'careers_url'
            
        Returns:
            Combined list of all jobs
        """
        
        all_jobs = []
        
        for company in companies:
            print(f"Scraping {company['name']}...")
            jobs = self.scrape_company_careers(company['name'], company['careers_url'])
            all_jobs.extend(jobs)
            time.sleep(self.delay)
        
        return all_jobs


# Predefined list of major tech companies in India
INDIAN_TECH_COMPANIES = [
    {"name": "TCS", "careers_url": "https://www.tcs.com/careers"},
    {"name": "Infosys", "careers_url": "https://www.infosys.com/careers"},
    {"name": "Wipro", "careers_url": "https://careers.wipro.com"},
    {"name": "HCL Technologies", "careers_url": "https://www.hcltech.com/careers"},
    {"name": "Tech Mahindra", "careers_url": "https://www.techmahindra.com/careers"},
    {"name": "Cognizant", "careers_url": "https://careers.cognizant.com"},
    {"name": "Accenture India", "careers_url": "https://www.accenture.com/in-en/careers"},
    {"name": "Amazon India", "careers_url": "https://www.amazon.jobs/en/locations/india"},
    {"name": "Microsoft India", "careers_url": "https://careers.microsoft.com/us/en/l/india-jobs"},
    {"name": "Google India", "careers_url": "https://careers.google.com/locations/india"},
    {"name": "Flipkart", "careers_url": "https://www.flipkartcareers.com"},
    {"name": "Paytm", "careers_url": "https://careers.paytm.com"},
    {"name": "Zomato", "careers_url": "https://www.zomato.com/careers"},
    {"name": "Swiggy", "careers_url": "https://careers.swiggy.com"},
    {"name": "Ola", "careers_url": "https://www.olacabs.com/careers"},
]
