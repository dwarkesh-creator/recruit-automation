"""
Matching Engine - AI-powered job matching algorithm
Scores jobs based on skills, academic profile, and preferences
"""

import numpy as np
from typing import Dict, List, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


class MatchingEngine:
    """
    Multi-factor matching engine that scores job-candidate fit
    """
    
    def __init__(self):
        self.vectorizer = TfidfVectorizer()
        
        # Weights for different factors (should sum to 1.0)
        self.weights = {
            "skills": 0.5,      # 50% weight on skills matching
            "academic": 0.25,   # 25% weight on academic profile
            "preferences": 0.25 # 25% weight on location/package/role preferences
        }
    
    def calculate_match_score(
        self,
        candidate_profile: Dict,
        job: Dict
    ) -> Tuple[float, Dict]:
        """
        Calculate overall match score and breakdown
        
        Args:
            candidate_profile: Dict with skills, academic info, preferences
            job: Dict with job details
            
        Returns:
            Tuple of (overall_score, match_details)
        """
        
        # Calculate individual scores
        skill_score = self._calculate_skill_match(
            candidate_profile.get("technical_skills", []),
            candidate_profile.get("soft_skills", []),
            job.get("required_skills", []),
            job.get("preferred_skills", [])
        )
        
        academic_score = self._calculate_academic_match(
            candidate_profile.get("degree"),
            candidate_profile.get("cgpa"),
            candidate_profile.get("graduation_year"),
            job
        )
        
        preference_score = self._calculate_preference_match(
            candidate_profile.get("preferences", {}),
            job
        )
        
        # Calculate weighted overall score
        overall_score = (
            self.weights["skills"] * skill_score +
            self.weights["academic"] * academic_score +
            self.weights["preferences"] * preference_score
        )
        
        # Build match details
        matched_skills, missing_skills = self._get_skill_breakdown(
            candidate_profile.get("technical_skills", []),
            job.get("required_skills", [])
        )
        
        match_details = {
            "skill_match_score": round(skill_score, 2),
            "academic_match_score": round(academic_score, 2),
            "preference_match_score": round(preference_score, 2),
            "matched_skills": matched_skills,
            "missing_skills": missing_skills,
            "reasons": self._generate_match_reasons(
                skill_score, academic_score, preference_score, matched_skills
            )
        }
        
        return round(overall_score, 2), match_details
    
    def _calculate_skill_match(
        self,
        candidate_tech_skills: List[str],
        candidate_soft_skills: List[str],
        required_skills: List[str],
        preferred_skills: List[str]
    ) -> float:
        """Calculate skills matching score using set overlap and semantic similarity"""
        
        if not required_skills:
            return 50.0  # Neutral score if no requirements specified
        
        all_candidate_skills = [s.lower() for s in candidate_tech_skills + candidate_soft_skills]
        all_required = [s.lower() for s in required_skills]
        all_preferred = [s.lower() for s in preferred_skills]
        
        # Exact match scoring
        required_matches = len(set(all_candidate_skills) & set(all_required))
        required_total = len(all_required)
        
        required_match_ratio = required_matches / required_total if required_total > 0 else 0
        
        # Preferred skills bonus
        preferred_matches = len(set(all_candidate_skills) & set(all_preferred))
        preferred_bonus = min(preferred_matches * 5, 20)  # Up to 20 bonus points
        
        # Base score from required skills (0-80)
        base_score = required_match_ratio * 80
        
        # Total score
        total_score = min(base_score + preferred_bonus, 100)
        
        return total_score
    
    def _calculate_academic_match(
        self,
        degree: str,
        cgpa: float,
        graduation_year: int,
        job: Dict
    ) -> float:
        """Calculate academic profile match score"""
        
        score = 0.0
        
        # CGPA scoring (0-50 points)
        if cgpa:
            if cgpa >= 8.0:
                score += 50
            elif cgpa >= 7.0:
                score += 40
            elif cgpa >= 6.0:
                score += 30
            else:
                score += 20
        else:
            score += 25  # Neutral if not provided
        
        # Graduation year relevance (0-30 points)
        if graduation_year:
            current_year = 2024
            years_since_grad = current_year - graduation_year
            
            if years_since_grad <= 0:  # Current student
                score += 30
            elif years_since_grad == 1:  # Recent grad
                score += 25
            elif years_since_grad <= 2:
                score += 20
            else:
                score += 10
        else:
            score += 15  # Neutral
        
        # Degree relevance (0-20 points)
        # This is simplified - in production, use NLP to match degree to job requirements
        if degree:
            job_title_lower = job.get("title", "").lower()
            degree_lower = degree.lower()
            
            # Basic keyword matching
            if any(keyword in job_title_lower for keyword in ["software", "developer", "engineer"]):
                if any(tech in degree_lower for tech in ["computer", "software", "it", "technology"]):
                    score += 20
                else:
                    score += 10
            else:
                score += 15
        else:
            score += 10
        
        return min(score, 100)
    
    def _calculate_preference_match(
        self,
        preferences: Dict,
        job: Dict
    ) -> float:
        """Calculate preference match score (location, package, job type)"""
        
        score = 0.0
        
        # Location preference (0-40 points)
        preferred_locations = [loc.lower() for loc in preferences.get("locations", [])]
        job_location = job.get("location", "").lower()
        
        if not preferred_locations:
            score += 20  # Neutral if no preference
        elif job_location in preferred_locations or "remote" in preferred_locations:
            score += 40
        elif any(loc in job_location for loc in preferred_locations):
            score += 30  # Partial match
        else:
            score += 10  # Location mismatch
        
        # Package preference (0-40 points)
        min_package = preferences.get("min_package", 0)
        max_package = preferences.get("max_package", float('inf'))
        job_package_min = job.get("package_min", 0)
        job_package_max = job.get("package_max", 0)
        
        if job_package_min == 0 and job_package_max == 0:
            score += 20  # Neutral if package not specified
        else:
            # Check if job package falls within candidate's range
            job_avg_package = (job_package_min + job_package_max) / 2 if job_package_max > 0 else job_package_min
            
            if min_package <= job_avg_package <= max_package:
                score += 40
            elif job_avg_package >= min_package:
                score += 30  # Exceeds minimum
            else:
                score += 15  # Below expectation
        
        # Job type preference (0-20 points)
        preferred_job_types = [jt.lower() for jt in preferences.get("job_types", [])]
        job_type = job.get("job_type", "").lower()
        
        if not preferred_job_types:
            score += 10  # Neutral
        elif job_type in preferred_job_types:
            score += 20
        else:
            score += 5
        
        return min(score, 100)
    
    def _get_skill_breakdown(
        self,
        candidate_skills: List[str],
        required_skills: List[str]
    ) -> Tuple[List[str], List[str]]:
        """Get lists of matched and missing skills"""
        
        candidate_set = set(s.lower() for s in candidate_skills)
        required_set = set(s.lower() for s in required_skills)
        
        matched = list(candidate_set & required_set)
        missing = list(required_set - candidate_set)
        
        return matched, missing
    
    def _generate_match_reasons(
        self,
        skill_score: float,
        academic_score: float,
        preference_score: float,
        matched_skills: List[str]
    ) -> List[str]:
        """Generate human-readable reasons for the match"""
        
        reasons = []
        
        if skill_score >= 70:
            reasons.append(f"Strong skill match ({len(matched_skills)} matching skills)")
        elif skill_score >= 50:
            reasons.append("Good skill alignment")
        
        if academic_score >= 70:
            reasons.append("Excellent academic profile")
        
        if preference_score >= 70:
            reasons.append("Matches your preferences")
        
        if not reasons:
            reasons.append("Potential opportunity for growth")
        
        return reasons
