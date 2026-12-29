"""
Shortlist Detection System
Monitors emails and portals to detect when candidate gets shortlisted
"""

import imaplib
import email
from email.header import decode_header
import re
from datetime import datetime, timedelta
from typing import List, Dict, Optional
from sqlalchemy.orm import Session
from app.models.application import Application
from app.models.user import User


class ShortlistDetector:
    """
    Detects shortlisting through multiple channels:
    1. Email monitoring
    2. Portal status checking
    3. Webhook callbacks (when available)
    """
    
    # Keywords that indicate shortlisting
    SHORTLIST_KEYWORDS = [
        'shortlisted', 'selected', 'next round', 'interview',
        'congratulations', 'pleased to inform', 'move forward',
        'schedule', 'interview invitation', 'next step',
        'technical round', 'hr round', 'assessment', 
        'coding test', 'screening call'
    ]
    
    # Keywords that indicate rejection
    REJECTION_KEYWORDS = [
        'regret', 'unfortunately', 'not selected', 'not moving forward',
        'other candidates', 'better fit', 'position has been filled',
        'thank you for your interest', 'closed the position'
    ]
    
    # Company email domains to monitor
    COMPANY_DOMAINS = [
        'tcs.com', 'infosys.com', 'wipro.com', 'hcl.com',
        'amazon.com', 'flipkart.com', 'paytm.com',
        'techmahindra.com', 'cognizant.com', 'accenture.com',
        'noreply', 'recruitment', 'careers', 'talent'
    ]
    
    def __init__(self, db: Session):
        self.db = db
    
    def monitor_candidate_email(self, candidate: User) -> List[Dict]:
        """
        Monitor candidate's email for shortlist notifications
        
        Returns list of detected shortlists
        """
        shortlists = []
        
        try:
            # Connect to email (requires candidate to provide app password)
            mail = self._connect_to_email(
                candidate.email,
                candidate.email_app_password
            )
            
            # Search for recent emails from companies
            email_ids = self._search_company_emails(mail, days=7)
            
            for email_id in email_ids:
                email_data = self._fetch_email(mail, email_id)
                
                # Analyze email content
                result = self._analyze_email(email_data)
                
                if result['is_shortlist']:
                    # Match to application
                    application = self._match_to_application(
                        candidate.id,
                        result['company'],
                        result['job_title']
                    )
                    
                    if application:
                        shortlists.append({
                            'application_id': application.id,
                            'status': 'shortlisted',
                            'details': result['details'],
                            'detected_at': datetime.utcnow()
                        })
            
            mail.logout()
            
        except Exception as e:
            print(f"Email monitoring error: {e}")
        
        return shortlists
    
    def _connect_to_email(self, email_address: str, password: str) -> imaplib.IMAP4_SSL:
        """Connect to email server"""
        
        # Detect email provider
        if 'gmail' in email_address:
            imap_server = 'imap.gmail.com'
        elif 'outlook' in email_address or 'hotmail' in email_address:
            imap_server = 'imap-mail.outlook.com'
        elif 'yahoo' in email_address:
            imap_server = 'imap.mail.yahoo.com'
        else:
            raise Exception("Email provider not supported")
        
        # Connect
        mail = imaplib.IMAP4_SSL(imap_server)
        mail.login(email_address, password)
        mail.select('inbox')
        
        return mail
    
    def _search_company_emails(self, mail: imaplib.IMAP4_SSL, days: int = 7) -> List[str]:
        """Search for emails from company domains"""
        
        # Calculate date
        since_date = (datetime.now() - timedelta(days=days)).strftime("%d-%b-%Y")
        
        email_ids = []
        
        # Search for each company domain
        for domain in self.COMPANY_DOMAINS:
            search_criteria = f'(FROM "{domain}" SINCE {since_date})'
            status, messages = mail.search(None, search_criteria)
            
            if status == 'OK':
                email_ids.extend(messages[0].split())
        
        return email_ids
    
    def _fetch_email(self, mail: imaplib.IMAP4_SSL, email_id: str) -> Dict:
        """Fetch and parse email"""
        
        status, msg_data = mail.fetch(email_id, '(RFC822)')
        
        if status != 'OK':
            return {}
        
        # Parse email
        email_body = msg_data[0][1]
        email_message = email.message_from_bytes(email_body)
        
        # Extract subject
        subject = decode_header(email_message['Subject'])[0][0]
        if isinstance(subject, bytes):
            subject = subject.decode()
        
        # Extract sender
        sender = email_message['From']
        
        # Extract body
        body = self._extract_email_body(email_message)
        
        return {
            'subject': subject,
            'sender': sender,
            'body': body,
            'date': email_message['Date']
        }
    
    def _extract_email_body(self, email_message) -> str:
        """Extract text body from email"""
        
        body = ""
        
        if email_message.is_multipart():
            for part in email_message.walk():
                if part.get_content_type() == "text/plain":
                    body = part.get_payload(decode=True).decode()
                    break
                elif part.get_content_type() == "text/html":
                    # Fallback to HTML
                    body = part.get_payload(decode=True).decode()
        else:
            body = email_message.get_payload(decode=True).decode()
        
        return body
    
    def _analyze_email(self, email_data: Dict) -> Dict:
        """Analyze email content for shortlist indicators"""
        
        subject = email_data.get('subject', '').lower()
        body = email_data.get('body', '').lower()
        combined_text = f"{subject} {body}"
        
        # Check for shortlist keywords
        shortlist_matches = sum(1 for keyword in self.SHORTLIST_KEYWORDS 
                               if keyword in combined_text)
        
        # Check for rejection keywords
        rejection_matches = sum(1 for keyword in self.REJECTION_KEYWORDS 
                               if keyword in combined_text)
        
        # Determine status
        is_shortlist = shortlist_matches > rejection_matches and shortlist_matches >= 2
        is_rejection = rejection_matches > shortlist_matches and rejection_matches >= 2
        
        # Extract company name
        company = self._extract_company_name(email_data.get('sender', ''))
        
        # Extract job title if mentioned
        job_title = self._extract_job_title(combined_text)
        
        # Extract interview details
        details = {}
        if is_shortlist:
            details = self._extract_interview_details(body)
        
        return {
            'is_shortlist': is_shortlist,
            'is_rejection': is_rejection,
            'company': company,
            'job_title': job_title,
            'details': details,
            'confidence': shortlist_matches / max(len(self.SHORTLIST_KEYWORDS), 1)
        }
    
    def _extract_company_name(self, sender: str) -> Optional[str]:
        """Extract company name from sender email"""
        
        # Try to get domain
        match = re.search(r'@([a-zA-Z0-9-]+)\.', sender)
        if match:
            domain = match.group(1)
            # Clean up common patterns
            domain = domain.replace('noreply', '').replace('careers', '')
            return domain.strip('-').title()
        
        return None
    
    def _extract_job_title(self, text: str) -> Optional[str]:
        """Extract job title from email text"""
        
        # Common patterns
        patterns = [
            r'position[:\s]+([A-Z][a-zA-Z\s]+)',
            r'role[:\s]+([A-Z][a-zA-Z\s]+)',
            r'for[:\s]+([A-Z][a-zA-Z\s]+)\s+position',
            r'applied for[:\s]+([A-Z][a-zA-Z\s]+)'
        ]
        
        for pattern in patterns:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                return match.group(1).strip()
        
        return None
    
    def _extract_interview_details(self, body: str) -> Dict:
        """Extract interview date, time, and location from email"""
        
        details = {}
        
        # Try to extract date
        date_patterns = [
            r'(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})',
            r'(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})'
        ]
        
        for pattern in date_patterns:
            match = re.search(pattern, body, re.IGNORECASE)
            if match:
                details['date'] = match.group(1)
                break
        
        # Try to extract time
        time_pattern = r'(\d{1,2}:\d{2}\s*(?:AM|PM)?)'
        time_match = re.search(time_pattern, body, re.IGNORECASE)
        if time_match:
            details['time'] = time_match.group(1)
        
        # Try to extract location/platform
        location_keywords = ['zoom', 'teams', 'meet', 'office', 'location']
        for keyword in location_keywords:
            if keyword in body.lower():
                # Extract sentence containing keyword
                sentences = body.split('.')
                for sentence in sentences:
                    if keyword in sentence.lower():
                        details['location'] = sentence.strip()
                        break
        
        return details
    
    def _match_to_application(self, user_id: int, company: str, 
                             job_title: Optional[str]) -> Optional[Application]:
        """Match email to existing application"""
        
        query = self.db.query(Application).join(
            Application.job
        ).filter(
            Application.user_id == user_id,
            Application.status.in_(['pending', 'applied'])
        )
        
        # Filter by company if known
        if company:
            query = query.filter(
                Application.job.has(company_name__ilike=f"%{company}%")
            )
        
        # Filter by job title if extracted
        if job_title:
            query = query.filter(
                Application.job.has(title__ilike=f"%{job_title}%")
            )
        
        # Get most recent application matching criteria
        return query.order_by(Application.applied_at.desc()).first()
    
    def check_portal_status(self, application: Application) -> Optional[str]:
        """
        Check application status directly on portal
        (Requires portal-specific implementation)
        """
        
        # This would use the portal adapters to login and check status
        # Simplified version here
        
        try:
            from app.services.application.portal_adapters import PortalAdapterFactory
            from selenium import webdriver
            
            # Setup browser
            driver = webdriver.Chrome()
            
            # Get appropriate adapter
            adapter = PortalAdapterFactory.get_adapter(
                application.job.application_url,
                driver
            )
            
            if adapter:
                # Login and check status
                # (This would require portal-specific status checking implementation)
                status = "pending"  # Placeholder
                
                driver.quit()
                return status
            
        except Exception as e:
            print(f"Portal status check error: {e}")
        
        return None
    
    def process_webhook(self, webhook_data: Dict) -> Dict:
        """
        Process webhook callback from companies that support it
        (For companies we have partnerships with)
        """
        
        return {
            'application_id': webhook_data.get('application_id'),
            'new_status': webhook_data.get('status'),
            'interview_details': webhook_data.get('interview_details', {})
        }


def send_shortlist_notification(candidate: User, application: Application, details: Dict):
    """Send notification to candidate about shortlist"""
    
    # Email notification
    from app.services.email.recruiter_email import RecruiterEmailService
    
    email_service = RecruiterEmailService()
    
    subject = f"🎉 Great News! You're Shortlisted at {application.job.company_name}"
    
    message = f"""
    <html>
    <body>
        <h2>Congratulations {candidate.full_name}!</h2>
        
        <p>You've been shortlisted for the position of <strong>{application.job.title}</strong> 
        at <strong>{application.job.company_name}</strong>!</p>
        
        <h3>Interview Details:</h3>
        <ul>
            <li>Date: {details.get('date', 'TBD')}</li>
            <li>Time: {details.get('time', 'TBD')}</li>
            <li>Location: {details.get('location', 'Check your email for details')}</li>
        </ul>
        
        <p>Please check your email for detailed instructions from the company.</p>
        
        <p>Good luck with your interview!</p>
        
        <p>Best regards,<br>Recruit Automated Team</p>
    </body>
    </html>
    """
    
    # In production, would actually send email
    print(f"Notification sent to {candidate.email}: {subject}")
    
    return True

# Add SMS notification support
# TODO: Integrate Twilio API
