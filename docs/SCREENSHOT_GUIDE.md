# Screenshot Guide

## How to Take Screenshots for README

### Required Screenshots

1. **Landing Page** (`landing.png`)
   - Navigate to: http://localhost:3000/
   - Wait for 3D character to load
   - Capture full page including:
     - Header with logo and navigation
     - Hero section with 3D animated character
     - Feature cards
     - Footer

2. **Dashboard** (`dashboard.png`)
   - Navigate to: http://localhost:3000/dashboard (after login)
   - Capture:
     - Navigation bar with user info
     - Job match cards with scores
     - "Auto Apply" buttons
     - Sidebar with filters

3. **Applications Page** (`applications.png`)
   - Navigate to: http://localhost:3000/applications
   - Capture:
     - Application status table
     - Company logos
     - Status badges (Pending, Applied, Shortlisted)
     - Timeline or progress indicators

4. **Profile Page** (`profile.png`)
   - Navigate to: http://localhost:3000/profile
   - Capture:
     - Profile information form
     - Resume upload section
     - Skills tags
     - Preferences (package, location, role)

### Screenshot Settings

- **Resolution**: 1920x1080 (Full HD)
- **Browser**: Chrome (latest)
- **Zoom Level**: 100%
- **Device Mode**: Desktop
- **Format**: PNG (high quality)

### Tools

**Windows:**
- **Snipping Tool**: Win + Shift + S
- **Greenshot**: Free, with annotation support
- **ShareX**: Free, with auto-upload

**Browser Extensions:**
- **Awesome Screenshot**: Full page capture
- **Fireshot**: Scrolling screenshot support

### Taking the Screenshot

1. Open http://localhost:3000 in Chrome
2. Press F12 → Toggle Device Toolbar (Ctrl+Shift+M)
3. Select "Responsive" and set to 1920x1080
4. Navigate to each page
5. Press Win + Shift + S → Drag to select full viewport
6. Save to `docs/screenshots/` with appropriate name

### After Screenshots

1. Place files in `docs/screenshots/`:
   - `landing.png`
   - `dashboard.png`
   - `applications.png`
   - `profile.png`

2. Verify images appear in README by opening:
   ```bash
   git add docs/screenshots/
   git commit -m "docs: add application screenshots"
   git push
   ```

3. Check GitHub README to see if images load

### Demo Data

If you need realistic data for screenshots:
- Use dummy candidate profiles
- Create sample job matches with high scores
- Mock application statuses (Applied, Shortlisted, Rejected)
- Use real company names and logos (fair use for portfolio)

### Optional: GIF Demo

Create an animated GIF showing the full flow:

1. Use **Screen to GIF** (Windows) or **LICEcap** (cross-platform)
2. Record sequence:
   - Landing → Register → Dashboard → Swipe → Auto Apply → Applications
3. Keep under 10MB
4. Save as `docs/screenshots/demo.gif`
5. Add to README:
   ```markdown
   ![Demo](docs/screenshots/demo.gif)
   ```

## Notes

- Remove any real personal information before screenshots
- Use placeholder data for sensitive fields
- Ensure UI looks polished (no console errors visible)
- Take screenshots in incognito mode for clean browser chrome
