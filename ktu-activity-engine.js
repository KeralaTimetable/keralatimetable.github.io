/**
 * ktu-activity-engine.js
 * Single source of truth for APJAKTU 2024 (63 rules) & 2019 (32 rules) Activity Points.
 * Shared by activity-points.html (manual) and activity-points-ai.html (AI verifier).
 */
(function (global) {
    "use strict";

    const G1 = "Group I", G2 = "Group II", G3 = "Group III";
    const BASE_STORAGE_KEY = "ktu_activity_points_tracker_v2";

    // Helper: A(code, group, exclusive, category, title, note, maxPoints, proof, tiers, meta)
    function A(code, group, exclusive, category, title, note, maxPoints, proof, tiers, meta = {}) {
        return {
            code,
            group,
            exclusive,
            category,
            title,
            note,
            maxPoints,
            proof,
            block: meta.block || code,
            blockMax: meta.blockMax || maxPoints,
            eventFamily: meta.eventFamily || code,
            perHour: Boolean(meta.perHour),
            tiers: tiers.map(([label, points]) => ({ label, points }))
        };
    }

    // =========================================================================
    // 1. OFFICIAL KTU 2024 SCHEME RULES (All 63 Codes: 1.1 to 3.17)
    // =========================================================================
    const ACTIVITIES_2024 = [
        // GROUP I (1.1 to 1.21)
        A("1.1", G1, true, "Sports, Arts & Cultural Activities", "Sports / Games / Arts (Participation)", "KTU Organized/Approved Events. Participation and winning points cannot be combined for the same event.", 40, "Certificate by Hosting College / University / Dean / Union Advisor", [["L1: College", 1], ["L2: Zonal", 5], ["L3: State / Univ", 10], ["L4: National", 20], ["L5: International", 40]], { block: "G1_SPORTS_ARTS", blockMax: 40, eventFamily: "FAM_SPORTS_ARTS" }),
        A("1.2", G1, true, "Sports, Arts & Cultural Activities", "Sports / Games / Arts (Winners 1st, 2nd & 3rd) — Single Events", "KTU Organized/Approved Individual Events. Only the highest level of achievement attained is counted.", 40, "Winner Certificate from Hosting Institution / University", [["L1: College Winner", 5], ["L2: Zonal Winner", 10], ["L3: State/Univ Winner", 20], ["L4: National Winner", 40], ["L5: Int'l Winner", 40]], { block: "G1_SPORTS_ARTS", blockMax: 40, eventFamily: "FAM_SPORTS_ARTS" }),
        A("1.3", G1, true, "Sports, Arts & Cultural Activities", "Sports / Games / Arts (Winners 1st, 2nd & 3rd) — Group Events", "KTU Organized/Approved Team/Group Events (1st, 2nd, or 3rd place).", 40, "Winner Certificate from Hosting Institution / University", [["L1: College Group", 3], ["L2: Zonal Group", 5], ["L3: State/Univ Group", 15], ["L4: National Group", 30], ["L5: Int'l Group", 40]], { block: "G1_SPORTS_ARTS", blockMax: 40, eventFamily: "FAM_SPORTS_ARTS" }),
        A("1.4", G1, false, "Sports, Arts & Cultural Activities", "Publication in College Magazine", "Articles, essays, poems, technical notes, or creative writing in officially released College Magazine. Limited to max 5 points per academic year.", 20, "Copy of publication or certification from Editorial Committee / Staff Advisor", [["+1 Magazine (5 pts/yr)", 5]]),
        A("1.5", G1, true, "Sports, Arts & Cultural Activities", "Four-Wheeler Driving License", "License MUST be obtained during the original B.Tech programme duration to be eligible.", 5, "Copy of Driving License (DL) clearly showing the issue date", [["4-Wheeler DL (Issued during course)", 5]]),
        A("1.6", G1, false, "Community Outreach & Social Initiatives", "Community Service & Allied Activities (Two Days)", "Special volunteer service in pandemics, natural disasters (floods, droughts, epidemics), or relief camp collection (5 pts per camp).", 10, "Certificate by NSS Officer, Faculty Coordinator, Govt Dept, Local Body, or NGO", [["+1 Service Camp (2 Days)", 5]], { block: "G1_COMM_SERV", blockMax: 10 }),
        A("1.7", G1, false, "Community Outreach & Social Initiatives", "Community Service & Allied Activities (Up to One Week)", "Special volunteer service in pandemics, natural disasters, epidemics, or relief operations up to 1 week (Combined max for 1.6 & 1.7 is 10 pts).", 10, "Certificate by NSS Officer, Faculty Coordinator, Govt Dept, Local Body, or NGO", [["Up to 1-Week Relief Service", 10]], { block: "G1_COMM_SERV", blockMax: 10 }),
        A("1.8", G1, false, "Community Outreach & Social Initiatives", "Blood Donation", "5 points per blood donation (Maximum 10 points).", 10, "Certificate from Govt / Medical College / District Hospital or SBTC Licensed Blood Bank", [["+1 Blood Donation", 5]]),
        A("1.9", G1, false, "Community Outreach & Social Initiatives", "THRIVE Project (Govt. of Kerala)", "Tribal Higher Education and Interactive Venture for Excellence (THRIVE) for a minimum of 5 days in a semester (10 pts/semester).", 20, "Official THRIVE Participation Certificate", [["+1 Semester (Min 5 Days)", 10]]),
        A("1.10", G1, true, "Community Outreach & Social Initiatives", "Tree Planting Done by Students", "Geo-tagged tree plantation verified by the University NSS Cell.", 5, "Tree geo-tagging certificate issued by the University NSS Cell", [["Geo-Tagged Tree Plantation", 5]]),
        A("1.11", G1, true, "NSS / NCC", "NSS Volunteer (Completed Two Years)", "Successfully completed two years of volunteership as per the NSS Manual (Overall NSS/NCC max cap is 40 points).", 40, "NSS Volunteership Certificate issued by the University NSS Cell", [["Completed 2 Years NSS", 30]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.12", G1, false, "NSS / NCC", "University Level Leadership Camps (100 Hours Camp)", "100-hour University level leadership camp.", 40, "Certificate issued by the University NSS Cell", [["100-Hour Leadership Camp", 20]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.13", G1, false, "NSS / NCC", "Winners in State Level NSS Festival / State NSS Meet", "First or Second place in State NSS festival, meet, or competitions organized by State Govt / State NSS Cell.", 40, "Certificate issued by University / State NSS Cell / NCC Directorate", [["State NSS Winner (1st / 2nd)", 15]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.14", G1, false, "NSS / NCC", "Special Service Certificate or Appreciation (NSS / NCC)", "Issued by State Government, State NSS Cell, or NCC Directorate for exceptional NSS/NCC activities.", 40, "Certificate issued by State Govt / State NSS Cell / NCC Directorate", [["Special Service / Appreciation", 15]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.15", G1, true, "NSS / NCC", "Recipient of State Awards / National Level Awards (NSS / NCC)", "State awards: 15 Points • National level awards: 25 Points.", 40, "Certificate issued by University / State NSS Cell / NCC Directorate", [["State Level Award", 15], ["National Level Award", 25]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.16", G1, false, "NSS / NCC", "Attending Approved National Camps / NIC / NYF / Pre-RDC", "National Integration Camp (NIC), National Youth Festival (NYF), or Pre-RDC.", 40, "Certificate issued by University / State NSS Cell / NCC Directorate", [["National Camp / NIC / NYF / Pre-RDC", 15]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.17", G1, false, "NSS / NCC", "10 Days Minimum Volunteer Service (50 Hours)", "In official programme of the State or special projects initiated by State Govt / State NSS / NCC Directorate.", 40, "Certificate issued by University / State NSS Cell / NCC Directorate", [["10-Day (50 Hrs) Volunteer Service", 15]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.18", G1, false, "NSS / NCC", "Republic Day Camp (RDC) / Independence Day Camp (IDC) / Int'l Events", "Participation in RDC, IDC, or International events approved by State Cell/Directorate of NSS/NCC.", 40, "Certificate issued by University / State NSS Cell / NCC Directorate", [["RDC / IDC / Approved Int'l Event", 25]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.19", G1, true, "NSS / NCC", "NCC Certificates", "1 Year NCC + Min Parade Attendance: 10 pts • NCC 'B' Certificate: 20 pts • NCC 'C' Certificate: 30 pts.", 40, "Certificate issued by the University / NCC Directorate", [["1 Yr NCC + Min Parade", 10], ["NCC 'B' Certificate", 20], ["NCC 'C' Certificate", 30]], { block: "G1_NSS_NCC", blockMax: 40 }),
        A("1.20", G1, false, "Health, Safety & Essential Life Skills", "Emergency Response, First Aid, CPR & Fire Safety Training", "Minimum half-day certified training in Emergency Response, First Aid, CPR, BLS, or Fire Safety organized at college level (5 pts/programme).", 10, "Certificate by Govt Org, Fire & Rescue, Registered Hospital, or Faculty/NSS Officer", [["+1 Training Programme", 5]], { block: "G1_LIFE_SKILLS", blockMax: 10 }),
        A("1.21", G1, true, "Health, Safety & Essential Life Skills", "Basic Swimming Proficiency", "5 points for students who know basic swimming (Combined max for 1.20 & 1.21 is 10 points).", 10, "Certificate from Panchayat/Municipality Instructor, Sports Council Coach, Academy, or College PE Dept", [["Basic Swimming Certified", 5]], { block: "G1_LIFE_SKILLS", blockMax: 10 }),

        // GROUP II (2.1 to 2.25)
        A("2.1", G2, true, "Technical Events, Competitions & Presentations", "Tech-Fest Participation (Organized or Approved by KTU)", "Level 1 (College): 2 pts • Level 2 (Zonal): 5 pts • Level 3 (State): 10 pts • Level 4 (National): 20 pts • Level 5 (Int'l): 30 pts.", 40, "Certificate issued by Organizing Institution & verified by SFA", [["L1: College", 2], ["L2: Zonal", 5], ["L3: State", 10], ["L4: National", 20], ["L5: International", 30]], { block: "G2_TECH_COMP", blockMax: 40, eventFamily: "FAM_TECH_FEST" }),
        A("2.2", G2, true, "Technical Events, Competitions & Presentations", "Tech-Fest Winners (Organized or Approved by KTU)", "Level 1 (College): 5 pts • Level 2 (Zonal): 10 pts • Level 3 (State): 20 pts • Level 4 (National): 40 pts • Level 5 (Int'l): 40 pts.", 40, "Winner Certificate issued by Organizing Institution & verified by SFA", [["L1: College Winner", 5], ["L2: Zonal Winner", 10], ["L3: State Winner", 20], ["L4: National Winner", 40], ["L5: Int'l Winner", 40]], { block: "G2_TECH_COMP", blockMax: 40, eventFamily: "FAM_TECH_FEST" }),
        A("2.3", G2, true, "Technical Events, Competitions & Presentations", "Professional Society Technical Competitions — Participation", "Organized by IEEE, IET, ASME, SAE, etc. (L1: 2 pts, L2: 5 pts, L3: 10 pts, L4: 15 pts, L5: 20 pts).", 40, "Certificate from Professional Society Chapter & verified by SFA", [["L1: College", 2], ["L2: Zonal", 5], ["L3: State", 10], ["L4: National", 15], ["L5: International", 20]], { block: "G2_TECH_COMP", blockMax: 40, eventFamily: "FAM_PROF_COMP" }),
        A("2.4", G2, true, "Technical Events, Competitions & Presentations", "Professional Society Technical Competitions — Winners (1st, 2nd & 3rd)", "Organized by IEEE, IET, ASME, SAE, etc. (L1: 3 pts, L2: 7 pts, L3: 15 pts, L4: 25 pts, L5: 35 pts).", 40, "Winner Certificate from Professional Society & verified by SFA", [["L1: College Winner", 3], ["L2: Zonal Winner", 7], ["L3: State Winner", 15], ["L4: National Winner", 25], ["L5: Int'l Winner", 35]], { block: "G2_TECH_COMP", blockMax: 40, eventFamily: "FAM_PROF_COMP" }),
        A("2.5", G2, false, "Technical Events, Competitions & Presentations", "Conferences, Seminars, Webinars, Workshops, STTPs at IITs / NITs / NIRF Top 100", "Conducted by IITs, IIITs, NITs, Central Universities, INI & NIRF Top 100 (Excludes workshops conducted as part of fests like Ragam). 5 pts/event.", 15, "Attendance Certificate verified by SFA", [["+1 Event (5 pts)", 5]]),
        A("2.6", G2, false, "Technical Events, Competitions & Presentations", "Poster Presentation — Participation", "Events organized/approved by KTU or conducted by IITs, IIITs, NITs, Central Universities, INI, and NIRF Top 100 institutions (5 pts/event).", 40, "Poster Presentation Certificate verified by SFA", [["+1 Poster Presentation", 5]], { block: "G2_PAPERS", blockMax: 40 }),
        A("2.7", G2, false, "Technical Events, Competitions & Presentations", "Paper Presentation — Participation (KTU / IITs / NITs / NIRF Top 100)", "Events organized by KTU or conducted by IITs, IIITs, NITs, Central Universities, INI & NIRF Top 100 (10 pts/event).", 40, "Paper Presentation Certificate verified by SFA", [["+1 Paper Presentation", 10]], { block: "G2_PAPERS", blockMax: 40, eventFamily: "FAM_PAPER_PREM" }),
        A("2.8", G2, true, "Technical Events, Competitions & Presentations", "Paper Presentation — Winners (KTU / IITs / NITs / NIRF Top 100)", "First Prize: 20 Points • Second and Third Prize: 15 Points.", 40, "Winner Certificate verified by SFA", [["2nd / 3rd Prize", 15], ["1st Prize", 20]], { block: "G2_PAPERS", blockMax: 40, eventFamily: "FAM_PAPER_PREM" }),
        A("2.9", G2, false, "Technical Events, Competitions & Presentations", "Paper Presentation — Participation (KTU Affiliated Institutions)", "Paper presentation at KTU affiliated colleges (5 Points / Event).", 40, "Participation Certificate verified by SFA", [["+1 Paper (KTU College)", 5]], { block: "G2_PAPERS", blockMax: 40, eventFamily: "FAM_PAPER_COLL" }),
        A("2.10", G2, true, "Technical Events, Competitions & Presentations", "Paper Presentation — Winners (KTU Affiliated Institutions)", "First Prize: 10 Points • Second and Third Prize: 7 Points.", 40, "Winner Certificate from KTU Affiliated Institution", [["2nd / 3rd Prize (KTU College)", 7], ["1st Prize (KTU College)", 10]], { block: "G2_PAPERS", blockMax: 40, eventFamily: "FAM_PAPER_COLL" }),
        A("2.11", G2, true, "Leadership & Management", "Membership in Student Professional Societies (Min 2 Academic Years)", "IEEE, IET, ASME, SAE, ACM, ASCE, ISA, etc. Member: 5 • Event Coordinator: 5/event • Execom: 10 • Secretary/Chair: 15.", 15, "Certificate from Faculty-in-Charge of Professional Society Chapter", [["Society Member (2 Yrs)", 5], ["Event Coordinator", 5], ["Execom Member", 10], ["Secretary / Chapter Chair", 15]]),
        A("2.12", G2, true, "Leadership & Management", "College Union & University Union Members", "College Execom: 15 • College Office Bearer: 20 • University Union Member: 25 • University Union Office Bearer: 30.", 30, "Certificate from College Union Advisor / Dean / Principal", [["College Union Execom", 15], ["College Office Bearer", 20], ["University Union Member", 25], ["Univ Union Office Bearer", 30]]),
        A("2.13", G2, false, "Leadership & Management", "Department Student Association Activities", "Executive Committee Member / Office Bearer: 5 pts/yr • Student Coordinator for an event: 5 pts/event.", 10, "Certificate issued by HoD", [["+1 Yr Execom / Office Bearer", 5], ["+1 Event Coordinator", 5]]),
        A("2.14", G2, false, "Leadership & Management", "Class Representatives (CR)", "5 Points per Academic Year (1 Class Representative per class).", 10, "Certificate verified by SFA", [["+1 Academic Year CR", 5]]),
        A("2.15", G2, true, "Leadership & Management", "Industrial Visit (IV) Coordinators (Minimum 6 Days)", "Maximum 2 Student Coordinators per class.", 5, "Certificate from Faculty Coordinator / HoD", [["IV Coordinator (Min 6 Days)", 5]]),
        A("2.16", G2, true, "Leadership & Management", "Placement Cell (CGPU — Minimum 1 Academic Year)", "Execom Member: 5 pts (1/class) • Coordinator/Convenor: 10 pts (Max 2; at least 1 female student).", 10, "Certificate issued by Staff-in-Charge of CGPU", [["CGPU Execom Member", 5], ["CGPU Coordinator / Convenor", 10]]),
        A("2.17", G2, false, "Leadership & Management", "IEDC Cell (Minimum 1 Academic Year)", "Execom Member / Office Bearer: 5 pts/yr • Student Coordinator for an event: 5 pts/event.", 10, "Certificate issued by Staff-in-Charge of IEDC Cell", [["+1 Yr Execom / Office Bearer", 5], ["+1 Event Coordinator", 5]]),
        A("2.18", G2, false, "Leadership & Management", "YIP (Young Innovators Programme, K-DISC — Min 1 Academic Year)", "Student Coordinator: 5 Points per Academic Year.", 10, "Certificate issued by K-DISC or authorized YIP officials", [["+1 Yr YIP Student Coordinator", 5]]),
        A("2.19", G2, true, "Leadership & Management", "STRIDE (Social Technology & Research for Inclusive Design Excellence, K-DISC)", "Min 1 Academic Year. Certified Volunteer: 5 • Member: 5 • Campus Leadership Core: 10 • High Impact Project Lead: L1 (10), L2 (15), L5 (20).", 20, "Certificate issued by K-DISC or authorized STRIDE officials", [["STRIDE Member / 1-Yr Volunteer", 5], ["Campus Core / Project L1", 10], ["Project Lead (L2)", 15], ["Project Lead (L5)", 20]]),
        A("2.20", G2, false, "Leadership & Management", "College Magazine Editorial Board (Other than Magazine Editor)", "5 Points per year (Awarded to a maximum of 8 students per academic year).", 10, "Certificate from Staff-in-Charge of Editorial Committee or Union Advisor", [["+1 Yr Editorial Board Member", 5]]),
        A("2.21", G2, false, "Leadership & Management", "Hobby Clubs under College Union", "Photography, Film, Music, Dance, Literary, Debate, Coding, Nature Club, etc. Execom/Convenor: 5 pts/academic year.", 10, "Certificate from Club Staff-in-Charge & College Union Advisor", [["+1 Yr Club Execom / Convenor", 5]]),
        A("2.22", G2, false, "FOSS, Internships & Standardized Certifications", "ICFOSS / FOSS Club Activities (Min 1 Academic Year)", "Member (≥2 activities): 5 • Workshop (≥2 days): 5 • Hackathon: 5 • FOSS Lead/Ambassador: 10 • Validated GitHub/GitLab/Wikipedia/OSM Contribution: 10 • ICFOSS Project/Internship (≥15 days): 10.", 20, "Certificate issued/approved by ICFOSS or FOSS Club Faculty-in-Charge", [["+Club Member / Workshop / Event", 5], ["+FOSS Lead / Ambassador", 10], ["+Open-Source Contrib / 15-Day Internship", 10]]),
        A("2.23", G2, true, "FOSS, Internships & Standardized Certifications", "Short-Term Internship / Clinical Exposure Training", "Minimum 2 Weeks or 10 Working Days.", 10, "Certificate issued by the Company / Organization / Institution", [["Completed ≥ 2 Weeks (10 Working Days)", 10]]),
        A("2.24", G2, true, "FOSS, Internships & Standardized Certifications", "English Proficiency Certifications (TOEFL / IELTS / PTE / BEC)", "Taken during course duration. 30 pts: TOEFL ≥105 / IELTS ≥7.5 / PTE ≥76 • 25 pts: TOEFL 95–104 / IELTS 7.0 / PTE 65–75 / BEC Higher C1 • 20 pts: TOEFL 80–94 / IELTS 6.5 / PTE 58–64 / BEC Vantage B2 • 15 pts: BEC Prelim B1.", 30, "Original / Digital Scorecard from official testing authority", [["BEC Preliminary (B1)", 15], ["TOEFL 80–94 / IELTS 6.5 / PTE 58–64 / BEC B2", 20], ["TOEFL 95–104 / IELTS 7.0 / PTE 65–75 / BEC C1", 25], ["TOEFL ≥105 / IELTS ≥7.5 / PTE ≥76", 30]]),
        A("2.25", G2, true, "FOSS, Internships & Standardized Certifications", "Aptitude Proficiency Certifications (GATE / GRE / CAT / GMAT)", "30 pts: GATE AIR Top 5000 / GRE ≥320 / CAT ≥95%ile / GMAT ≥700 • 25 pts: GATE AIR 5001–15000 / GRE 310–319 / CAT 90–94%ile / GMAT 650–699 • 20 pts: Qualified GATE / GRE 300–309 / CAT 85–89%ile / GMAT 600–649.", 30, "Official Scorecard with score, percentile & candidate details", [["Qualified GATE / GRE 300+ / CAT 85%+ / GMAT 600+", 20], ["GATE AIR 5001–15000 / GRE 310+ / CAT 90%+ / GMAT 650+", 25], ["GATE Top 5000 / GRE ≥320 / CAT ≥95% / GMAT ≥700", 30]]),

        // GROUP III (3.1 to 3.17)
        A("3.1", G3, false, "Industry Exposure, Academic Projects & Internships", "Industrial Visit / Industrial Training Report (S5 or S6)", "Report based on visits to a minimum of 4 industries relevant to your branch with observations, processes, learning outcomes & supporting photos (5 Points; combined max for 3.1–3.3 is 20 pts).", 20, "IV Report certified by accompanying Faculty Coordinators & SFA", [["Approved IV Report (Min 4 Industries)", 5]], { block: "G3_IND_PROJ", blockMax: 20 }),
        A("3.2", G3, false, "Industry Exposure, Academic Projects & Internships", "Best Mini Project / Best Project / Best Seminar (From Each Class)", "Minimum class strength must be 30 students to grant these 5 points.", 20, "Certificate by Project/Seminar Coordinator & SFA, approved by HoD", [["Best Mini Project / Project / Seminar", 5]], { block: "G3_IND_PROJ", blockMax: 20 }),
        A("3.3", G3, false, "Industry Exposure, Academic Projects & Internships", "Long-Term Internship (Minimum 3.5 Months)", "Minimum period of three and a half months as per KTU Long-Term Internship Guidelines.", 20, "Internship Completion Certificate mentioning start & end dates (≥3.5 months)", [["Completed ≥ 3.5 Months Internship", 15]], { block: "G3_IND_PROJ", blockMax: 20 }),
        A("3.4", G3, true, "Industry Exposure, Academic Projects & Internships", "LEAP – IIT Madras Incubation Cell Skill Development Bootcamps", "1. LEAP Bootcamps (LPB01 & LPB02): 10 pts • 2. LEAP Courses (LP1XX/LP2XX/LP3XX): 15 pts/course • 3. LEAP Project/Prototype: 20 pts.", 30, "Official LEAP Certificate / Project Completion Letter from IITMIC", [["LEAP Bootcamp (LPB01 & LPB02)", 10], ["LEAP Course (LP1XX / 2XX / 3XX)", 15], ["LEAP Mentor Project / Prototype", 20]]),
        A("3.5", G3, true, "Industry Exposure, Academic Projects & Internships", "YIP – Young Innovators Programme (K-DISC)", "1. Idea Submitted & Accepted: 5 pts • 2. Preliminary Winner (Shortlisted for District): 10 pts • 3. District Winner/Finalist: 20 pts • 4. State Level Winner: 35 pts.", 35, "Certificate issued by K-DISC / YIP Officials", [["Idea Accepted in YIP Portal", 5], ["Preliminary Winner (District Shortlist)", 10], ["District Level Winner / Finalist", 20], ["State Level Winner", 35]]),
        A("3.6", G3, true, "Industry Exposure, Academic Projects & Internships", "STRIDE – Social Technology & Research for Inclusive Design Excellence", "1. Idea Accepted (Phase 1): 5 pts • 2. Top 100+ Teams (Phase 2): 10 pts • 3. Top 30+ Teams (State Finalists - Phase 3): 20 pts • 4. State Level Winners: 35 pts.", 35, "Certificate issued by K-DISC / STRIDE Officials", [["Phase 1 Completed (Idea Accepted)", 5], ["Top 100+ Teams (Phase 2)", 10], ["Top 30+ Teams (State Finalists - Phase 3)", 20], ["State Level Winners", 35]]),
        A("3.7", G3, true, "Industry Exposure, Academic Projects & Internships", "GDC AI Workforce Internship Program", "1. AI Grading Test: 5 pts • 2. Learning Track: 15 pts • 3. Fellowship Track Coursework: 25 pts • 4. 6-Month Internship (GDC Fellow): 35 pts.", 35, "Certificate issued by AICTE / Program Executor / NHM", [["AI Grading Test Completed", 5], ["Learning Track Completed", 15], ["Fellowship Track Coursework", 25], ["6-Month Internship (GDC Fellow)", 35]]),
        A("3.8", G3, true, "Industry Exposure, Academic Projects & Internships", "ICFOSS: Certified Working FOSS-Based Solution or Innovation", "Working FOSS-based solution or innovation certified by ICFOSS.", 25, "Certificate issued by ICFOSS", [["ICFOSS Certified Solution", 25]]),
        A("3.9", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Start-up Company (Legally Registered)", "Registered under MSME, DPIIT, ROC, Kerala Startup Mission (KSUM), or any recognized Government body.", 40, "Documentary evidence issued by competent authority", [["Legally Registered Start-up", 30]], { block: "G3_IPR_INNOV", blockMax: 40 }),
        A("3.10", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Patents (Filed / Published / Granted / Licensed)", "Application filed with IPO/WIPO: 20 pts • Published in Patent Journal: 30 pts • Patent Granted/Approved: 40 pts • Patent Licensed to Industry: 40 pts.", 40, "Official Patent Application / Publication / Grant Document", [["Patent Filed (IPO/WIPO)", 20], ["Patent Published in Journal", 30], ["Patent Granted / Approved", 40], ["Patent Licensed to Industry", 40]], { block: "G3_IPR_INNOV", blockMax: 40 }),
        A("3.11", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Prototype Development & Testing / Industry Adopted Technology", "Functional working model validated by Innovation Cell/Govt agency (40 pts) OR Innovative hardware/software formally adopted by a reputed industry (40 pts).", 40, "Prototype Validation Certificate OR Official Industry Adoption Letter / MoU", [["Validated Working Prototype", 40], ["Technology Adopted by Industry", 40]], { block: "G3_IPR_INNOV", blockMax: 40 }),
        A("3.12", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Venture Capital / Angel Funding", "Receiving venture capital or angel investment for a student-developed product or idea.", 40, "Funding agreement, sanction letter, or investment confirmation", [["Received VC / Angel Funding", 40]], { block: "G3_IPR_INNOV", blockMax: 40 }),
        A("3.13", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Societal Innovations", "Innovative solutions addressing community needs implemented through IEDC, Local Bodies, NGOs, or Govt Agencies with measurable impact.", 40, "Validation letter confirming implementation & measurable social impact", [["Validated Societal Innovation", 40]], { block: "G3_IPR_INNOV", blockMax: 40 }),
        A("3.14", G3, true, "Innovation, Entrepreneurship, IPR & Research", "Research Publication in Reputed Journals", "1. SCI / SCIE / Scopus Q1–Q2 Journals: 40 Points • 2. SCI / SCIE / Scopus Q3–Q4 Journals: 25 Points.", 40, "Published Paper Copy or Official Acceptance Letter from Editorial Office", [["SCI / SCIE / Scopus Q3–Q4 Journal", 25], ["SCI / SCIE / Scopus Q1–Q2 Journal", 40]]),
        A("3.15", G3, true, "National & International Hackathons & Skilling", "National Level Hackathons (Winners)", "Examples: Smart India Hackathon (SIH), KAVACH Cybersecurity Hackathon, and hackathons by MoE, MHA, AICTE, or Central Govt Ministries. 1st Prize: 40 pts • 2nd Prize: 35 pts • 3rd Prize: 30 pts.", 40, "Certificate issued by the Hackathon Organizing Authority", [["3rd Prize", 30], ["2nd Prize", 35], ["1st Prize", 40]]),
        A("3.16", G3, true, "National & International Hackathons & Skilling", "International Level Hackathons (Participation & Winners)", "Examples: NASA Space Apps Challenge, Microsoft Imagine Cup, Google Solution Challenge, IBM Call for Code, Meta Global Hackathon, IEEE YESIST12 Finals, AWS, Hack Zurich, Junction. Participation: 30 pts • 2nd/3rd Prize: 35 pts • 1st Prize: 40 pts.", 40, "Certificate issued by the Hackathon Organizing Authority", [["Participation", 30], ["2nd / 3rd Prize", 35], ["1st Prize", 40]]),
        A("3.17", G3, false, "National & International Hackathons & Skilling", "Skilling Certificates (Approved by the University — 1 Point per Hour)", "Includes courses by KTU + K-DISC, SWAYAM / NPTEL, and IIT Bombay Spoken Tutorial approved by BoS/Academic Council. Awarded at 1 point per hour of course duration (Multiple courses allowed up to 40 pts).", 40, "Certificate indicating course duration (verified against KTU Approved List by SFA)", [["+1 Hour", 1], ["+5 Hours", 5], ["+10 Hours", 10], ["+15 Hours", 15], ["+20 Hours", 20], ["+30 Hours (NPTEL)", 30], ["+40 Hours (Max)", 40]], { perHour: true })
    ];

    // =========================================================================
    // 2. OFFICIAL KTU 2019 SCHEME RULES (All 32 Codes: 1 to 32)
    // =========================================================================
    const ACTIVITIES_2019 = [
        A("1", G1, true, "1. National Initiatives Participation", "NCC (Minimum Duration: 1 Year)", "Base: 60 points. For 'C' Certificate / outstanding performance, additional marks up to 20 (Max: 80 pts).", 80, "(a) Certificate / (b) Letter from Authorities", [["NCC (1 Year)", 60], ["NCC + C-Cert / Outstanding (Max)", 80]]),
        A("2", G1, true, "1. National Initiatives Participation", "NSS (Minimum Duration: 1 Year)", "Base: 60 points. For C-certificate / outstanding performance, additional marks up to 20 (Max: 80 pts).", 80, "(a) Certificate / (b) Letter from Authorities", [["NSS (1 Year)", 60], ["NSS + Outstanding Performance (Max)", 80]]),
        A("3", G1, false, "2. Sports & Games Participation", "Sports (Min Duration: 1 Year) — Participation & Prize Bonuses", "L1: 8, L2: 15, L3: 25, L4: 40, L5: 60 + Winner bonuses (+10/+8/+5 or +20/+16/+12). Max 60 (80 for L4/L5 winning).", 80, "(a) Certificate", [["L1: College (8)", 8], ["L2: Zonal (15)", 15], ["L3: State/Univ (25)", 25], ["L4: National (40)", 40], ["L5: Int'l (60)", 60], ["+1st Prize (L1–L3: +10)", 10], ["+2nd Prize (L1–L3: +8)", 8], ["+3rd Prize (L1–L3: +5)", 5], ["+1st Prize (L4–L5: +20)", 20]]),
        A("4", G1, false, "2. Sports & Games Participation", "Games (Min Duration: 1 Year) — Participation & Prize Bonuses", "L1: 8, L2: 15, L3: 25, L4: 40, L5: 60 + Winner bonuses. Max 60 (80 for L4/L5 winning).", 80, "(a) Certificate", [["L1: College (8)", 8], ["L2: Zonal (15)", 15], ["L3: State/Univ (25)", 25], ["L4: National (40)", 40], ["L5: Int'l (60)", 60], ["+1st Prize (L1–L3: +10)", 10], ["+2nd Prize (L1–L3: +8)", 8], ["+3rd Prize (L1–L3: +5)", 5], ["+1st Prize (L4–L5: +20)", 20]]),
        A("5", G1, false, "3. Cultural Activities Participation", "Music (Min Duration: 1 Year) — Participation & Prize Bonuses", "L1: 8, L2: 12, L3: 20, L4: 40, L5: 60 + Winner bonuses. Max 60 (80 for L4/L5 winning).", 80, "(a) Certificate", [["L1: College (8)", 8], ["L2: Zonal (12)", 12], ["L3: State/Univ (20)", 20], ["L4: National (40)", 40], ["L5: Int'l (60)", 60], ["+1st Prize (+10)", 10], ["+2nd Prize (+8)", 8], ["+3rd Prize (+5)", 5]]),
        A("6", G1, false, "3. Cultural Activities Participation", "Performing Arts (Min Duration: 1 Year)", "L1: 8, L2: 12, L3: 20, L4: 40, L5: 60 + Winner bonuses.", 80, "(a) Certificate", [["L1: College (8)", 8], ["L2: Zonal (12)", 12], ["L3: State/Univ (20)", 20], ["L4: National (40)", 40], ["L5: Int'l (60)", 60], ["+1st Prize (+10)", 10], ["+2nd Prize (+8)", 8], ["+3rd Prize (+5)", 5]]),
        A("7", G1, false, "3. Cultural Activities Participation", "Literary Arts (Min Duration: 1 Year)", "L1: 8, L2: 12, L3: 20, L4: 40, L5: 60 + Winner bonuses.", 80, "(a) Certificate", [["L1: College (8)", 8], ["L2: Zonal (12)", 12], ["L3: State/Univ (20)", 20], ["L4: National (40)", 40], ["L5: Int'l (60)", 60], ["+1st Prize (+10)", 10], ["+2nd Prize (+8)", 8], ["+3rd Prize (+5)", 5]]),
        A("8", G2, true, "4. Professional Self Initiatives", "Tech Fest, Tech Quiz", "L1: 10 • L2: 20 • L3: 30 • L4: 40 • L5: 50.", 50, "(a) Certificate", [["L1: College", 10], ["L2: Zonal", 20], ["L3: State/Univ", 30], ["L4: National", 40], ["L5: International", 50]]),
        A("9", G2, false, "4. Professional Self Initiatives", "MOOC with Final Assessment Certificate", "50 Points for completing a recognized MOOC with final assessment certificate.", 50, "(a) Certificate", [["MOOC with Final Assessment", 50]]),
        A("10", G2, true, "4. Professional Self Initiatives", "Competitions Conducted by Professional Societies (IEEE, IET, ASME, SAE, NASA etc.)", "L1: 10 • L2: 15 • L3: 20 • L4: 30 • L5: 40.", 40, "(a) Certificate", [["L1: College", 10], ["L2: Zonal", 15], ["L3: State/Univ", 20], ["L4: National", 30], ["L5: International", 40]]),
        A("11", G2, false, "4. Professional Self Initiatives", "Attending Full-Time Conference / Seminars / Exhibitions / Workshop / STTP at IITs / NITs", "20 Points per event (Maximum 40 points).", 40, "(a) Certificate", [["+1 Event at IIT/NIT", 20]]),
        A("12", G2, true, "4. Professional Self Initiatives", "Paper Presentation / Publication at IITs / NITs", "30 Points + Additional 10 points for certificate of recognition (Max 40 points).", 40, "(a) Certificate", [["Paper Presentation at IIT/NIT", 30], ["With Certificate of Recognition", 40]]),
        A("13", G2, true, "4. Professional Self Initiatives", "Poster Presentation at IITs / NITs", "20 Points + Additional 10 points for certificate of recognition (Max 30 points).", 30, "(a) Certificate", [["Poster Presentation at IIT/NIT", 20], ["With Certificate of Recognition", 30]]),
        A("14", G2, true, "4. Professional Self Initiatives", "Industrial Training / Internship (At Least for 5 Full Days)", "20 Points for completing at least 5 full days of industrial training/internship.", 20, "(a) Certificate / (b) Letter from Authorities", [["Internship / Training (≥ 5 Full Days)", 20]]),
        A("15", G2, false, "4. Professional Self Initiatives", "Industrial / Exhibition Visits", "5 Points per visit (Maximum 10 points).", 10, "(a) Certificate / (b) Letter / (d) Documentary Evidence", [["+1 Industrial Visit", 5]]),
        A("16", G2, true, "4. Professional Self Initiatives", "Foreign Language Skill (TOEFL / IELTS / BEC Exams etc.)", "50 Points (Maximum 50 points).", 50, "(a) Certificate", [["TOEFL / IELTS / BEC Certified", 50]]),
        A("17", G3, true, "5. Entrepreneurship and Innovation", "Start-up Company – Registered Legally", "60 Points for a legally registered start-up company.", 60, "(d) Documentary Evidence", [["Registered Start-up Company", 60]]),
        A("18", G3, false, "5. Entrepreneurship and Innovation", "Patent – Filed", "30 Points per patent filed (Maximum 60 points).", 60, "(d) Documentary Evidence", [["+1 Patent Filed", 30]]),
        A("19", G3, false, "5. Entrepreneurship and Innovation", "Patent – Published", "35 Points for published patent (Maximum 60 points).", 60, "(d) Documentary Evidence", [["Patent Published", 35]]),
        A("20", G3, false, "5. Entrepreneurship and Innovation", "Patent – Approved", "50 Points for approved patent (Maximum 60 points).", 60, "(d) Documentary Evidence", [["Patent Approved", 50]]),
        A("21", G3, true, "5. Entrepreneurship and Innovation", "Patent – Licensed", "80 Points for licensed patent (Maximum 80 points).", 80, "(d) Documentary Evidence", [["Patent Licensed", 80]]),
        A("22", G3, true, "5. Entrepreneurship and Innovation", "Prototype Developed and Tested", "60 Points for developing and testing a working prototype.", 60, "(d) Documentary Evidence", [["Prototype Developed & Tested", 60]]),
        A("23", G3, true, "5. Entrepreneurship and Innovation", "Awards for Products Developed", "60 Points for awards received for developed products.", 60, "(d) Documentary Evidence", [["Award for Product Developed", 60]]),
        A("24", G3, true, "5. Entrepreneurship and Innovation", "Innovative Technologies Developed and Used by Industries / Users", "60 Points.", 60, "(d) Documentary Evidence", [["Technology Used by Industry/Users", 60]]),
        A("25", G3, true, "5. Entrepreneurship and Innovation", "Got Venture Capital Funding for Innovative Ideas / Products", "80 Points.", 80, "(d) Documentary Evidence", [["Venture Capital Funding Secured", 80]]),
        A("26", G3, true, "5. Entrepreneurship and Innovation", "Startup Employment (Offering Jobs to ≥2 Persons ≥ Rs. 15,000/month)", "80 Points.", 80, "(d) Documentary Evidence", [["Startup Employment (≥2 Jobs)", 80]]),
        A("27", G3, true, "5. Entrepreneurship and Innovation", "Societal Innovations", "50 Points for verified societal innovations.", 50, "(d) Documentary Evidence", [["Societal Innovation", 50]]),
        A("28", G3, true, "6. Leadership & Management", "Student Professional Societies (IEEE, IET, ASME, SAE, NASA etc.)", "Core Coordinator: 15 • Sub Coordinator: 10 • Volunteer: 5.", 40, "(d) Documentary Evidence", [["Volunteer", 5], ["Sub Coordinator", 10], ["Core Coordinator", 15]]),
        A("29", G3, true, "6. Leadership & Management", "College Association Chapters (Mechanical, Civil, Electrical etc.)", "Core Coordinator: 15 • Sub Coordinator: 10 • Volunteer: 5.", 40, "(d) Documentary Evidence", [["Volunteer", 5], ["Sub Coordinator", 10], ["Core Coordinator", 15]]),
        A("30", G3, true, "6. Leadership & Management", "Festival & Technical Events (College Approved)", "Core Coordinator: 15 • Sub Coordinator: 10 • Volunteer: 5.", 40, "(d) Documentary Evidence", [["Volunteer", 5], ["Sub Coordinator", 10], ["Core Coordinator", 15]]),
        A("31", G3, true, "6. Leadership & Management", "Hobby Clubs", "Core Coordinator: 15 • Sub Coordinator: 10 • Volunteer: 5.", 40, "(d) Documentary Evidence", [["Volunteer", 5], ["Sub Coordinator", 10], ["Core Coordinator", 15]]),
        A("32", G3, true, "6. Leadership & Management", "Elected Student Representatives", "Chairman: 30 • Secretary: 25 • Other Council Members: 15.", 40, "(d) Documentary Evidence", [["Other Council Member", 15], ["Secretary", 25], ["Chairman", 30]])
    ];

    const MAP_2024 = Object.fromEntries(ACTIVITIES_2024.map(r => [r.code, r]));
    const MAP_2019 = Object.fromEntries(ACTIVITIES_2019.map(r => [r.code, r]));

    function getDataset(scheme = "2024") {
        return scheme === "2019" ? ACTIVITIES_2019 : ACTIVITIES_2024;
    }

    function getRule(code, scheme = "2024") {
        const clean = String(code || "").replace(/^#/, "").trim();
        return (scheme === "2019" ? MAP_2019 : MAP_2024)[clean] || null;
    }

    function getRequirements(scheme = "2024", category = "regular") {
        if (scheme === "2024") {
            if (category === "lateral") return { total: 90, perGroup: 30, credits: 3 };
            if (category === "pwd")     return { total: 60, perGroup: 20, credits: 3 };
            return { total: 120, perGroup: 40, credits: 3 };
        }
        if (category === "lateral") return { total: 75, perGroup: 100, credits: 2 };
        if (category === "pwd")     return { total: 50, perGroup: 100, credits: 2 };
        return { total: 100, perGroup: 100, credits: 2 };
    }

    /**
     * Snaps AI-suggested points/hours to the exact official KTU tier points
     * so an LLM can never award invalid point numbers.
     */
    function resolveOfficialPoints(rule, rawPoints, hours) {
        if (!rule) return 0;

        // Rule 3.17: 1 point per hour, capped at 40
        if (rule.perHour) {
            const val = Number(hours) || Number(rawPoints) || 0;
            return Math.max(0, Math.min(Math.round(val), rule.maxPoints));
        }

        const tiers = rule.tiers || [];
        if (tiers.length === 0) return Math.min(Number(rawPoints) || 0, rule.maxPoints);
        if (tiers.length === 1) return tiers[0].points;

        const target = Number(rawPoints) || 0;
        if (target <= 0) return 0;

        // Exact tier match or nearest valid tier
        let closest = tiers[0].points;
        let minDiff = Math.abs(target - closest);
        for (const t of tiers) {
            const diff = Math.abs(target - t.points);
            if (diff < minDiff) {
                minDiff = diff;
                closest = t.points;
            }
        }
        return Math.min(closest, rule.maxPoints);
    }

    /**
     * Core KTU Calculation Engine:
     * 1. Validates & snaps each certificate to official tier points.
     * 2. Exclusive codes: keeps ONLY the highest-point certificate per code.
     * 3. Guideline (i): keeps ONLY the highest-point certificate per Event Family
     *    (e.g., Participation 2.1 vs Winner 2.2 cannot be combined).
     * 4. Accumulative codes (e.g., 1.8 Blood Donation, 2.5 Workshops, 3.17 Skilling):
     *    allows multiple certificates up to code.maxPoints and shared sub-block caps.
     * 5. Enforces Group I, II, III caps (40 / 30 / 20 for 2024 Scheme).
     */
    function evaluateCertificates(rawItems, { scheme = "2024", category = "regular", certMap = [] } = {}) {
        const req = getRequirements(scheme, category);
        const indexed = (rawItems || []).map((r, i) => {
            const code = String(r.code || "").replace(/^#/, "").trim();
            const rule = getRule(code, scheme);
            const snappedPts = r.eligible && rule ? resolveOfficialPoints(rule, r.points, r.hours) : 0;
            return {
                ...r,
                code,
                rule,
                resolvedPoints: snappedPts,
                originalOrder: i,
                certObj: certMap[(r.certIndex || (i + 1)) - 1] || certMap[i] || null
            };
        });

        // Track highest certificate for exclusive codes & shared event families
        const bestByExclusiveCode = {};
        const bestByFamily = {};

        indexed.forEach(item => {
            if (!item.eligible || !item.rule || item.resolvedPoints <= 0) return;

            if (item.rule.exclusive) {
                const cur = bestByExclusiveCode[item.code];
                if (!cur || item.resolvedPoints > cur.pts) {
                    bestByExclusiveCode[item.code] = { order: item.originalOrder, pts: item.resolvedPoints };
                }
            }

            // Event-family suppression only applies when multiple codes share a family (e.g. 1.1/1.2/1.3, 2.1/2.2)
            const fam = item.rule.eventFamily;
            if (fam && fam.startsWith("FAM_")) {
                const curFam = bestByFamily[fam];
                if (!curFam || item.resolvedPoints > curFam.pts) {
                    bestByFamily[fam] = { order: item.originalOrder, pts: item.resolvedPoints };
                }
            }
        });

        const codeEarned = {};
        const blockEarned = {};
        const processed = new Array(indexed.length);

        // Sort descending so highest-value certificates claim caps first
        const sorted = [...indexed].sort((a, b) => b.resolvedPoints - a.resolvedPoints);

        sorted.forEach(item => {
            const { rule, code, resolvedPoints } = item;

            if (!item.eligible || !rule || resolvedPoints <= 0) {
                processed[item.originalOrder] = {
                    ...item,
                    status: "rejected",
                    awardedPoints: 0,
                    group: rule?.group || "Ineligible",
                    note: item.reason || `Does not meet KTU ${scheme} Handbook eligibility criteria.`
                };
                return;
            }

            // 1. Exclusive code rule (only highest attainment counted)
            if (rule.exclusive && bestByExclusiveCode[code]?.order !== item.originalOrder) {
                processed[item.originalOrder] = {
                    ...item,
                    status: "capped",
                    awardedPoints: 0,
                    group: rule.group,
                    note: `Superseded (Highest Tier Only): Highest achievement (${bestByExclusiveCode[code].pts} pts) for Code #${code} (${rule.title}) is already counted.`
                };
                return;
            }

            // 2. Guideline (i) Event Family rule (no combining participation + winner)
            const fam = rule.eventFamily;
            if (fam && fam.startsWith("FAM_") && bestByFamily[fam]?.order !== item.originalOrder) {
                processed[item.originalOrder] = {
                    ...item,
                    status: "capped",
                    awardedPoints: 0,
                    group: rule.group,
                    note: `Superseded per KTU Guideline (i): Participation and winning points cannot be combined — highest achievement (${bestByFamily[fam].pts} pts) is already counted.`
                };
                return;
            }

            // 3. Per-code maximum cap (for accumulative rules like 1.8, 2.5, 3.17)
            const curCodePts = codeEarned[code] || 0;
            if (curCodePts >= rule.maxPoints) {
                processed[item.originalOrder] = {
                    ...item,
                    status: "capped",
                    awardedPoints: 0,
                    group: rule.group,
                    note: `Maximum limit (${rule.maxPoints} pts) already reached for Code #${code} (${rule.title}).`
                };
                return;
            }

            // 4. Shared sub-block cap (e.g. NSS/NCC 40, Comm Service 10, Life Skills 10, IV/Projects 20)
            const curBlkPts = blockEarned[rule.block] || 0;
            if (curBlkPts >= rule.blockMax) {
                processed[item.originalOrder] = {
                    ...item,
                    status: "capped",
                    awardedPoints: 0,
                    group: rule.group,
                    note: `Maximum sub-block limit (${rule.blockMax} pts) reached for ${rule.title}.`
                };
                return;
            }

            const award = Math.min(
                resolvedPoints,
                rule.maxPoints - curCodePts,
                rule.blockMax - curBlkPts
            );

            codeEarned[code] = curCodePts + award;
            blockEarned[rule.block] = curBlkPts + award;

            processed[item.originalOrder] = {
                ...item,
                status: "accepted",
                awardedPoints: award,
                group: rule.group,
                note: item.reason || `Verified under Code #${code} (${rule.title}).`
            };
        });

        // Group & Total aggregation
        let rawG1 = 0, rawG2 = 0, rawG3 = 0;
        let accepted = 0, capped = 0, rejected = 0;

        processed.forEach(p => {
            if (p.status === "accepted") {
                accepted++;
                if (p.group === G1) rawG1 += p.awardedPoints;
                else if (p.group === G2) rawG2 += p.awardedPoints;
                else if (p.group === G3) rawG3 += p.awardedPoints;
            } else if (p.status === "capped") capped++;
            else rejected++;
        });

        const g1 = scheme === "2024" ? Math.min(rawG1, req.perGroup) : rawG1;
        const g2 = scheme === "2024" ? Math.min(rawG2, req.perGroup) : rawG2;
        const g3 = scheme === "2024" ? Math.min(rawG3, req.perGroup) : rawG3;
        const total = scheme === "2024" ? (g1 + g2 + g3) : Math.min(rawG1 + rawG2 + rawG3, req.total);

        return {
            scheme,
            category,
            total,
            target: req.total,
            groupCap: req.perGroup,
            overallPct: Math.min(100, Math.round((total / req.total) * 100)),
            groups: {
                g1: { pts: g1, raw: rawG1, pct: Math.min(100, Math.round((g1 / req.perGroup) * 100)) },
                g2: { pts: g2, raw: rawG2, pct: Math.min(100, Math.round((g2 / req.perGroup) * 100)) },
                g3: { pts: g3, raw: rawG3, pct: Math.min(100, Math.round((g3 / req.perGroup) * 100)) }
            },
            counts: { accepted, capped, rejected },
            items: processed
        };
    }

    // Account-scoped storage key (matches activity-points.html exactly)
    function getStorageKey() {
        const s = global.KTUFlow?.getAccountSession?.() || null;
        if (s && (s.uid || s.username)) {
            const idPart = String(s.uid || s.username).toLowerCase();
            return `${BASE_STORAGE_KEY}_${idPart}`;
        }
        return BASE_STORAGE_KEY;
    }

    global.KTUActivityEngine = {
        ACTIVITIES_2024,
        ACTIVITIES_2019,
        getDataset,
        getRule,
        getRequirements,
        resolveOfficialPoints,
        evaluateCertificates,
        getStorageKey
    };
})(window);
