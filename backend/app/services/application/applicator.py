"""
Job Application Automation - Semi-automated form filling
"""

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC
from typing import Dict, Optional
import time


class JobApplicator:
    """
    Automate job application form filling
    Semi-automated: fills forms but requires user to click submit
    """
    
    def __init__(self):
        self.driver = None
    
    def setup_browser(self, headless: bool = False):
        """Setup Selenium browser"""
        chrome_options = Options()
        
        if headless:
            chrome_options.add_argument('--headless')
        
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--start-maximized')
        
        # Disable automation detection
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        self.driver = webdriver.Chrome(options=chrome_options)
        
        # Execute CDP commands to prevent detection
        self.driver.execute_cdp_cmd('Page.addScriptToEvaluateOnNewDocument', {
            'source': '''
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined
                })
            '''
        })
    
    def fill_application_form(
        self,
        application_url: str,
        candidate_data: Dict,
        resume_path: str
    ) -> Dict:
        """
        Pre-fill job application form
        
        Args:
            application_url: URL to application form
            candidate_data: Dict with candidate info
            resume_path: Path to resume file
            
        Returns:
            Dict with status and instructions for user
        """
        
        if not self.driver:
            self.setup_browser()
        
        try:
            # Navigate to application URL
            self.driver.get(application_url)
            time.sleep(3)  # Wait for page load
            
            # Try to identify and fill common form fields
            filled_fields = self._fill_common_fields(candidate_data)
            
            # Try to upload resume
            resume_uploaded = self._upload_resume(resume_path)
            
            # Return status - DO NOT auto-submit
            return {
                "status": "pre_filled",
                "filled_fields": filled_fields,
                "resume_uploaded": resume_uploaded,
                "message": "Form pre-filled. Please review and click Submit button.",
                "instructions": "The browser window will remain open. Review the information and submit manually."
            }
            
        except Exception as e:
            return {
                "status": "error",
                "message": f"Error filling form: {str(e)}"
            }
    
    def _fill_common_fields(self, candidate_data: Dict) -> list:
        """Fill common form fields"""
        
        filled_fields = []
        
        # Common field patterns
        field_mappings = {
            "name": ["name", "full_name", "fullname", "candidate_name"],
            "email": ["email", "email_address", "e-mail"],
            "phone": ["phone", "mobile", "contact", "phone_number"],
            "linkedin": ["linkedin", "linkedin_url"],
            "github": ["github", "github_url"],
        }
        
        for field_type, field_names in field_mappings.items():
            value = candidate_data.get(field_type)
            
            if not value:
                continue
            
            for field_name in field_names:
                try:
                    # Try by name attribute
                    input_field = self.driver.find_element(By.NAME, field_name)
                    input_field.clear()
                    input_field.send_keys(value)
                    filled_fields.append(field_name)
                    break
                except:
                    try:
                        # Try by id
                        input_field = self.driver.find_element(By.ID, field_name)
                        input_field.clear()
                        input_field.send_keys(value)
                        filled_fields.append(field_name)
                        break
                    except:
                        continue
        
        return filled_fields
    
    def _upload_resume(self, resume_path: str) -> bool:
        """Try to upload resume file"""
        
        try:
            # Look for file input
            file_inputs = self.driver.find_elements(By.CSS_SELECTOR, "input[type='file']")
            
            if file_inputs:
                # Upload to first file input found
                file_inputs[0].send_keys(resume_path)
                time.sleep(2)  # Wait for upload
                return True
            
            return False
            
        except Exception as e:
            print(f"Error uploading resume: {e}")
            return False
    
    def wait_for_manual_submission(self, timeout: int = 300):
        """
        Wait for user to manually submit the form
        
        Args:
            timeout: Maximum time to wait (default 5 minutes)
        """
        
        try:
            # Wait for URL change or success message
            current_url = self.driver.current_url
            
            WebDriverWait(self.driver, timeout).until(
                lambda driver: driver.current_url != current_url or
                              self._check_for_success_message()
            )
            
            return {
                "status": "submitted",
                "message": "Application submitted successfully!"
            }
            
        except Exception as e:
            return {
                "status": "timeout",
                "message": "Submission timeout. Please check the application status manually."
            }
    
    def _check_for_success_message(self) -> bool:
        """Check if success message appears on page"""
        
        success_keywords = ["success", "submitted", "thank you", "received", "confirmation"]
        
        try:
            page_text = self.driver.find_element(By.TAG_NAME, "body").text.lower()
            return any(keyword in page_text for keyword in success_keywords)
        except:
            return False
    
    def close_browser(self):
        """Close browser"""
        if self.driver:
            self.driver.quit()
            self.driver = None
    
    def get_browser_session(self):
        """Return browser instance for external control"""
        return self.driver
