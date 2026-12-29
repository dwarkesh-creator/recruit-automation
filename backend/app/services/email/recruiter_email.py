"""
Recruiter Email Service - Send personalized emails to recruiters
"""

from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail, Attachment, FileContent, FileName, FileType, Disposition
from typing import Dict, Optional
import base64
from app.core.config import settings


class RecruiterEmailService:
    """
    Send personalized emails to recruiters
    """
    
    def __init__(self):
        self.sg = SendGridAPIClient(settings.SENDGRID_API_KEY) if settings.SENDGRID_API_KEY else None
    
    def send_application_email(
        self,
        recruiter_email: str,
        candidate: Dict,
        job: Dict,
        resume_path: Optional[str] = None,
        custom_message: Optional[str] = None
    ) -> Dict:
        """
        Send application email to recruiter
        
        Args:
            recruiter_email: Recruiter's email address
            candidate: Candidate information
            job: Job details
            resume_path: Path to resume file (optional)
            custom_message: Custom message from candidate (optional)
            
        Returns:
            Dict with status and message
        """
        
        if not self.sg:
            return {
                "status": "error",
                "message": "SendGrid API key not configured"
            }
        
        try:
            # Generate email content
            subject = self._generate_subject(candidate, job)
            html_content = self._generate_email_body(candidate, job, custom_message)
            
            # Create email
            message = Mail(
                from_email=settings.EMAIL_FROM,
                to_emails=recruiter_email,
                subject=subject,
                html_content=html_content
            )
            
            # Attach resume if provided
            if resume_path:
                self._attach_resume(message, resume_path, candidate.get("full_name", "candidate"))
            
            # Send email
            response = self.sg.send(message)
            
            if response.status_code in [200, 201, 202]:
                return {
                    "status": "success",
                    "message": f"Email sent successfully to {recruiter_email}"
                }
            else:
                return {
                    "status": "error",
                    "message": f"Failed to send email. Status: {response.status_code}"
                }
                
        except Exception as e:
            return {
                "status": "error",
                "message": f"Error sending email: {str(e)}"
            }
    
    def _generate_subject(self, candidate: Dict, job: Dict) -> str:
        """Generate email subject line"""
        
        return f"Application for {job.get('title')} - {candidate.get('full_name', 'Candidate')}"
    
    def _generate_email_body(
        self,
        candidate: Dict,
        job: Dict,
        custom_message: Optional[str] = None
    ) -> str:
        """
        Generate personalized email body
        """
        
        # Extract candidate info
        name = candidate.get("full_name", "Candidate")
        email = candidate.get("email", "")
        phone = candidate.get("phone", "")
        linkedin = candidate.get("linkedin_url", "")
        
        # Job info
        job_title = job.get("title", "")
        company = job.get("company_name", "")
        
        # Build email HTML
        html = f"""
        <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
                <h2 style="color: #2c3e50;">Application for {job_title}</h2>
                
                <p>Dear Hiring Manager,</p>
                
                <p>I am writing to express my strong interest in the <strong>{job_title}</strong> position at <strong>{company}</strong>.</p>
                
                {f'<p>{custom_message}</p>' if custom_message else ''}
                
                <p>I am a motivated fresh graduate with relevant skills and a strong desire to contribute to your team. 
                I believe my qualifications align well with the requirements for this role.</p>
                
                <p>Please find my resume attached for your review. I would welcome the opportunity to discuss how my 
                background and skills would be a great fit for this position.</p>
                
                <div style="margin: 30px 0; padding: 15px; background-color: #f8f9fa; border-left: 4px solid #007bff;">
                    <h3 style="margin-top: 0; color: #007bff;">Contact Information</h3>
                    <p style="margin: 5px 0;"><strong>Name:</strong> {name}</p>
                    <p style="margin: 5px 0;"><strong>Email:</strong> {email}</p>
                    {f'<p style="margin: 5px 0;"><strong>Phone:</strong> {phone}</p>' if phone else ''}
                    {f'<p style="margin: 5px 0;"><strong>LinkedIn:</strong> <a href="{linkedin}">{linkedin}</a></p>' if linkedin else ''}
                </div>
                
                <p>Thank you for considering my application. I look forward to hearing from you.</p>
                
                <p>Best regards,<br>
                <strong>{name}</strong></p>
                
                <hr style="margin-top: 30px; border: none; border-top: 1px solid #eee;">
                <p style="font-size: 12px; color: #777; text-align: center;">
                    This email was sent via Recruit Automated - Smart Job Application Platform
                </p>
            </div>
        </body>
        </html>
        """
        
        return html
    
    def _attach_resume(self, message: Mail, resume_path: str, candidate_name: str):
        """Attach resume to email"""
        
        try:
            with open(resume_path, 'rb') as f:
                resume_data = f.read()
            
            encoded_resume = base64.b64encode(resume_data).decode()
            
            # Determine file type
            if resume_path.endswith('.pdf'):
                file_type = "application/pdf"
                extension = "pdf"
            else:
                file_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                extension = "docx"
            
            attachment = Attachment(
                FileContent(encoded_resume),
                FileName(f"{candidate_name}_Resume.{extension}"),
                FileType(file_type),
                Disposition('attachment')
            )
            
            message.attachment = attachment
            
        except Exception as e:
            print(f"Error attaching resume: {e}")
    
    def extract_recruiter_email(self, job: Dict) -> Optional[str]:
        """
        Extract or generate recruiter email from job posting
        """
        
        # Check if email is already in job data
        if job.get("recruiter_email"):
            return job["recruiter_email"]
        
        # Try common patterns
        company_name = job.get("company_name", "").lower().replace(" ", "")
        
        # Common email patterns for Indian companies
        patterns = [
            f"careers@{company_name}.com",
            f"hr@{company_name}.com",
            f"recruitment@{company_name}.com",
            f"hiring@{company_name}.com",
        ]
        
        # Return first pattern (in production, should verify these)
        return patterns[0] if patterns else None

# Add email template variations
# Template A/B testing
