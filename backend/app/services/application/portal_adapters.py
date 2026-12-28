"""
Portal-Specific Adapters for Autonomous Application
Handles different ATS platforms (Workday, Taleo, Greenhouse, etc.)
"""

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.common.keys import Keys
from abc import ABC, abstractmethod
import time
import random
from typing import Dict, Optional


class PortalAdapter(ABC):
    """Base class for all portal adapters"""
    
    def __init__(self, driver: webdriver.Chrome):
        self.driver = driver
        self.wait = WebDriverWait(driver, 10)
    
    @abstractmethod
    def detect_portal(self, url: str) -> bool:
        """Detect if this adapter can handle the given portal"""
        pass
    
    @abstractmethod
    def apply(self, job_url: str, candidate_data: Dict, resume_path: str) -> Dict:
        """Execute autonomous application"""
        pass
    
    def human_delay(self, min_seconds: float = 1.0, max_seconds: float = 3.0):
        """Add human-like delay"""
        time.sleep(random.uniform(min_seconds, max_seconds))
    
    def type_like_human(self, element, text: str):
        """Type text with human-like speed"""
        for char in text:
            element.send_keys(char)
            time.sleep(random.uniform(0.05, 0.15))


class WorkdayAdapter(PortalAdapter):
    """
    Adapter for Workday-based portals
    Used by: TCS, Infosys, HCL, Tech Mahindra, many others
    """
    
    def detect_portal(self, url: str) -> bool:
        return 'myworkdayjobs.com' in url or 'workday' in url.lower()
    
    def apply(self, job_url: str, candidate_data: Dict, resume_path: str) -> Dict:
        try:
            # Navigate to job
            self.driver.get(job_url)
            self.human_delay(2, 4)
            
            # Click Apply button
            apply_btn = self.wait.until(
                EC.element_to_be_clickable((By.XPATH, "//a[contains(text(), 'Apply')]"))
            )
            apply_btn.click()
            self.human_delay()
            
            # Check if login required
            if self._needs_account():
                self._create_or_login(candidate_data)
            
            # Fill personal information
            self._fill_personal_info(candidate_data)
            
            # Fill education
            self._fill_education(candidate_data)
            
            # Upload resume
            self._upload_resume(resume_path)
            
            # Answer questions
            self._answer_questions(candidate_data)
            
            # Submit application
            confirmation_id = self._submit_application()
            
            return {
                "status": "success",
                "application_id": confirmation_id,
                "portal": "Workday"
            }
            
        except Exception as e:
            return {
                "status": "error",
                "error": str(e),
                "portal": "Workday"
            }
    
    def _needs_account(self) -> bool:
        """Check if account creation/login is required"""
        try:
            self.driver.find_element(By.XPATH, "//input[@type='email']")
            return True
        except:
            return False
    
    def _create_or_login(self, candidate_data: Dict):
        """Create account or login if exists"""
        # Attempt login first
        email_field = self.driver.find_element(By.XPATH, "//input[@type='email']")
        self.type_like_human(email_field, candidate_data['email'])
        
        # Check if password field appears (account exists)
        try:
            password_field = WebDriverWait(self.driver, 3).until(
                EC.presence_of_element_located((By.XPATH, "//input[@type='password']"))
            )
            # Login with stored password
            self.type_like_human(password_field, candidate_data.get('workday_password', ''))
            self.driver.find_element(By.XPATH, "//button[@type='submit']").click()
        except:
            # New account - create
            self._create_new_account(candidate_data)
    
    def _create_new_account(self, candidate_data: Dict):
        """Create new Workday account"""
        # Fill name
        first_name = self.driver.find_element(By.NAME, "firstName")
        self.type_like_human(first_name, candidate_data['first_name'])
        
        last_name = self.driver.find_element(By.NAME, "lastName")
        self.type_like_human(last_name, candidate_data['last_name'])
        
        # Create password
        password = candidate_data.get('generated_password', 'TempPass123!')
        password_field = self.driver.find_element(By.NAME, "password")
        self.type_like_human(password_field, password)
        
        # Submit
        self.driver.find_element(By.XPATH, "//button[@type='submit']").click()
        self.human_delay()
    
    def _fill_personal_info(self, candidate_data: Dict):
        """Fill personal information section"""
        fields_map = {
            "phone": candidate_data.get('phone', ''),
            "address": candidate_data.get('address', ''),
            "city": candidate_data.get('city', ''),
            "postalCode": candidate_data.get('pincode', '')
        }
        
        for field_name, value in fields_map.items():
            try:
                field = self.driver.find_element(By.NAME, field_name)
                self.type_like_human(field, value)
                self.human_delay(0.5, 1.5)
            except:
                continue  # Field might not be required
    
    def _fill_education(self, candidate_data: Dict):
        """Fill education details"""
        try:
            # School/Institution
            school = self.driver.find_element(By.NAME, "school")
            self.type_like_human(school, candidate_data.get('institution', ''))
            
            # Degree
            degree = self.driver.find_element(By.NAME, "degree")
            self.type_like_human(degree, candidate_data.get('degree', ''))
            
            # Field of Study
            field_of_study = self.driver.find_element(By.NAME, "fieldOfStudy")
            self.type_like_human(field_of_study, candidate_data.get('specialization', ''))
            
            # GPA
            gpa = self.driver.find_element(By.NAME, "gpa")
            self.type_like_human(gpa, str(candidate_data.get('cgpa', '')))
            
            # Graduation Year
            grad_year = self.driver.find_element(By.NAME, "graduationYear")
            self.type_like_human(grad_year, str(candidate_data.get('graduation_year', '')))
            
        except:
            pass  # Some fields might be optional
    
    def _upload_resume(self, resume_path: str):
        """Upload resume file"""
        try:
            file_input = self.driver.find_element(By.XPATH, "//input[@type='file']")
            file_input.send_keys(resume_path)
            self.human_delay(2, 4)  # Wait for upload
        except Exception as e:
            raise Exception(f"Resume upload failed: {e}")
    
    def _answer_questions(self, candidate_data: Dict):
        """Answer common application questions"""
        # Common questions handled automatically
        questions_answers = {
            "Are you legally authorized to work": "Yes",
            "Do you require sponsorship": "No",
            "Are you a fresher": "Yes",
            "Years of experience": "0"
        }
        
        for question, answer in questions_answers.items():
            try:
                # Find question text
                question_elements = self.driver.find_elements(By.XPATH, f"//*[contains(text(), '{question}')]")
                if question_elements:
                    # Find associated input/select
                    parent = question_elements[0].find_element(By.XPATH, "..")
                    
                    # Try radio button
                    try:
                        radio = parent.find_element(By.XPATH, f".//input[@value='{answer}']")
                        radio.click()
                    except:
                        # Try text input
                        try:
                            text_input = parent.find_element(By.TAG_NAME, "input")
                            self.type_like_human(text_input, answer)
                        except:
                            pass
            except:
                continue
    
    def _submit_application(self) -> str:
        """Submit the application"""
        # Find and click submit button
        submit_btn = self.wait.until(
            EC.element_to_be_clickable((By.XPATH, "//button[contains(text(), 'Submit')]"))
        )
        
        # Take screenshot before submission
        self.driver.save_screenshot(f"pre_submit_{int(time.time())}.png")
        
        submit_btn.click()
        self.human_delay(3, 5)
        
        # Wait for confirmation page
        try:
            confirmation = self.wait.until(
                EC.presence_of_element_located((By.XPATH, "//*[contains(text(), 'Application submitted')]"))
            )
            
            # Try to extract application ID
            try:
                app_id_element = self.driver.find_element(By.XPATH, "//*[contains(text(), 'Application ID')]")
                app_id = app_id_element.text.split(':')[-1].strip()
            except:
                app_id = f"WORKDAY_{int(time.time())}"
            
            return app_id
            
        except:
            raise Exception("Application submission confirmation not found")


class TaleoAdapter(PortalAdapter):
    """
    Adapter for Taleo-based portals
    Used by: Oracle, IBM, Nike, many enterprise companies
    """
    
    def detect_portal(self, url: str) -> bool:
        return 'taleo.net' in url or 'taleo' in url.lower()
    
    def apply(self, job_url: str, candidate_data: Dict, resume_path: str) -> Dict:
        try:
            self.driver.get(job_url)
            self.human_delay()
            
            # Taleo-specific application flow
            # Click Apply Now
            apply_btn = self.wait.until(
                EC.element_to_be_clickable((By.ID, "applyLink"))
            )
            apply_btn.click()
            
            # Fill form (Taleo has specific field IDs)
            self._fill_taleo_form(candidate_data)
            
            # Upload resume
            self._upload_to_taleo(resume_path)
            
            # Submit
            confirmation_id = self._submit_taleo()
            
            return {
                "status": "success",
                "application_id": confirmation_id,
                "portal": "Taleo"
            }
            
        except Exception as e:
            return {
                "status": "error",
                "error": str(e),
                "portal": "Taleo"
            }
    
    def _fill_taleo_form(self, candidate_data: Dict):
        """Fill Taleo-specific form fields"""
        field_mappings = {
            "firstName": candidate_data.get('first_name', ''),
            "lastName": candidate_data.get('last_name', ''),
            "email": candidate_data.get('email', ''),
            "phone": candidate_data.get('phone', ''),
            "city": candidate_data.get('city', '')
        }
        
        for field_id, value in field_mappings.items():
            try:
                field = self.driver.find_element(By.ID, field_id)
                self.type_like_human(field, value)
            except:
                continue
    
    def _upload_to_taleo(self, resume_path: str):
        """Upload resume in Taleo format"""
        try:
            file_input = self.driver.find_element(By.ID, "resumeUpload")
            file_input.send_keys(resume_path)
            self.human_delay(2, 4)
        except:
            raise Exception("Taleo resume upload failed")
    
    def _submit_taleo(self) -> str:
        """Submit Taleo application"""
        submit = self.driver.find_element(By.ID, "submitButton")
        submit.click()
        self.human_delay(3, 5)
        
        # Extract confirmation
        try:
            confirmation = self.driver.find_element(By.CLASS_NAME, "confirmationNumber")
            return confirmation.text
        except:
            return f"TALEO_{int(time.time())}"


class GreenhouseAdapter(PortalAdapter):
    """
    Adapter for Greenhouse-based portals
    Used by: Airbnb, Pinterest, Stripe, modern tech companies
    """
    
    def detect_portal(self, url: str) -> bool:
        return 'greenhouse.io' in url or 'boards.greenhouse.io' in url
    
    def apply(self, job_url: str, candidate_data: Dict, resume_path: str) -> Dict:
        try:
            self.driver.get(job_url)
            self.human_delay()
            
            # Greenhouse flow
            apply_btn = self.wait.until(
                EC.element_to_be_clickable((By.ID, "submit_app"))
            )
            apply_btn.click()
            
            # Fill Greenhouse form
            self._fill_greenhouse_form(candidate_data)
            
            # Upload resume
            self._upload_to_greenhouse(resume_path)
            
            # Submit
            confirmation_id = self._submit_greenhouse()
            
            return {
                "status": "success",
                "application_id": confirmation_id,
                "portal": "Greenhouse"
            }
            
        except Exception as e:
            return {
                "status": "error",
                "error": str(e),
                "portal": "Greenhouse"
            }
    
    def _fill_greenhouse_form(self, candidate_data: Dict):
        """Fill Greenhouse form"""
        # Greenhouse uses standard form names
        fields = {
            "first_name": candidate_data.get('first_name', ''),
            "last_name": candidate_data.get('last_name', ''),
            "email": candidate_data.get('email', ''),
            "phone": candidate_data.get('phone', '')
        }
        
        for name, value in fields.items():
            try:
                field = self.driver.find_element(By.NAME, name)
                self.type_like_human(field, value)
            except:
                continue
    
    def _upload_to_greenhouse(self, resume_path: str):
        """Upload to Greenhouse"""
        file_input = self.driver.find_element(By.NAME, "resume")
        file_input.send_keys(resume_path)
        self.human_delay(2, 4)
    
    def _submit_greenhouse(self) -> str:
        """Submit Greenhouse application"""
        submit = self.driver.find_element(By.ID, "submit_app")
        submit.click()
        self.human_delay(3, 5)
        
        return f"GREENHOUSE_{int(time.time())}"


# Factory to get appropriate adapter
class PortalAdapterFactory:
    """Factory to get the right adapter for a portal"""
    
    adapters = [
        WorkdayAdapter,
        TaleoAdapter,
        GreenhouseAdapter
    ]
    
    @classmethod
    def get_adapter(cls, url: str, driver: webdriver.Chrome) -> Optional[PortalAdapter]:
        """Get appropriate adapter for the given portal URL"""
        for adapter_class in cls.adapters:
            adapter = adapter_class(driver)
            if adapter.detect_portal(url):
                return adapter
        return None
