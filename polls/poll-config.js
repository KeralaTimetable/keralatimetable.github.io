// ============================================================================
// KTU EXAM REVIEW HUB — OFFICIAL POLL CONFIG (polls/poll-config.js)
// Sources:
//   - KTU/EX-II#1/957/2026 (09.12.2026) — B.Tech S1 (R, S) Exam Dec 2026 (2024 Scheme)
//   - KTU/SOEX-IV/2122/2024 (07.11.2026) — B.Tech S3 (R, S) Exam Nov 2026 (2024 Scheme)
//   - KTU/EX-II#1/1833/2025 (07.11.2026) — B.Tech S5 (R) Exam Nov 2026 (2024 Scheme)
//   - KTU/SOEX-IV/2122/2024 (07.11.2026) — B.Tech S7 (R, S) Exam Nov 2026 (2019 Scheme)
//
// Auto-Timing Rule:
//   - Morning exams (S1 All Slots): 9:30 AM – 12:00 PM IST -> polls open 12:00:00+05:30.
//   - Morning exams (S7 All Slots): 9:30 AM – 12:30 PM IST -> polls open 12:30:00+05:30.
//   - Afternoon exams (S3 All, S5 A/C/D/E): 1:30 PM – 4:00 PM IST -> polls open 16:00:00+05:30.
//   - Friday afternoon exam (S5 Slot B): 2:00 PM – 4:30 PM IST -> polls open 16:30:00+05:30.
//   - All polls auto-lock 24h after opening.
//
// Shareable Links:
//   - S1 Series   : https://keralatimetable.in/polls/?exam=btech-s1-2024
//   - S1 Poll     : https://keralatimetable.in/polls/?s=s1-2024-<lowercase-code>
//   - S3 Series   : https://keralatimetable.in/polls/?exam=btech-s3-2024
//   - S3 Poll     : https://keralatimetable.in/polls/?s=s3-2024-<lowercase-code>
//   - S5 Series   : https://keralatimetable.in/polls/?exam=btech-s5-2024
//   - S5 Poll     : https://keralatimetable.in/polls/?s=s5-2024-<lowercase-code>
//   - S7 Series   : https://keralatimetable.in/polls/?exam=btech-s7-2019
//   - S7 Poll     : https://keralatimetable.in/polls/?s=s7-2019-<lowercase-code>
// ============================================================================

(function () {
    function buildSlotSubjects(semPrefix, semLabel, slot, day, openDate, closeDate, rows, openTime = "16:00:00") {
        const opensAt = `${openDate}T${openTime}+05:30`;
        const closesAt = `${closeDate}T${openTime}+05:30`;
        return rows.map(([code, subjectName, branch]) => ({
            id: `${semPrefix}-${code.toLowerCase()}`,
            day,
            slot,
            code,
            subjectName,
            branch,
            tags: [branch, semLabel, `Slot ${slot} • Day ${day}`],
            opensAt,
            closesAt
        }));
    }

    // ========================================================================
    // B.TECH S1 (R, S) DECEMBER 2026 — 2024 SCHEME
    // Note: Slot A (14.12.2026) was postponed — kept commented out below until
    // KTU announces the rescheduled date.
    // ========================================================================
    const s1Dec2026Subjects = [
        // ====================================================================
        // SLOT B — EXAM DAY 1 — 17.12.2026 (Thursday, 9:30 AM – 12:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s1-2024", "S1", "B", 1, "2026-12-17", "2026-12-18", [
            ["GAPHT121", "Physics for Information Science", "Group A"],
            ["GBPHT121", "Physics for Electrical Science", "Group B"],
            ["GCCYT122", "Chemistry for Physical Science", "Group C"],
            ["GDCYT122", "Chemistry for Life Science", "Group D"],
            ["GXCYT122", "Chemistry for Information Science / Electrical Science", "Group A & B"],
            ["GZPHT121", "Physics for Physical Science / Life Science", "Group C & D"]
        ], "12:00:00"),

        // ====================================================================
        // SLOT C — EXAM DAY 2 — 29.12.2026 (Tuesday, 9:30 AM – 12:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s1-2024", "S1", "C", 2, "2026-12-29", "2026-12-30", [
            ["GCEST103", "Engineering Mechanics", "Group C"],
            ["GMEST103", "Engineering Graphics and Computer Aided Drawing", "Group A, B & D"]
        ], "12:00:00"),

        // ====================================================================
        // SLOT D — EXAM DAY 3 — 31.12.2026 (Thursday, 9:30 AM – 12:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s1-2024", "S1", "D", 3, "2026-12-31", "2027-01-01", [
            ["GCEST104", "Introduction to Mechanical Engineering & Civil Engineering", "Group C"],
            ["GDBBT104", "Basic Concepts of Biotechnology and Biochemical Engineering", "Group D · BT"],
            ["GDFTT104", "Introduction to Food Technology", "Group D · FT"],
            ["GXEST104", "Introduction to Electrical & Electronics Engineering", "Group A & B"]
        ], "12:00:00"),

        // ====================================================================
        // SLOT F — EXAM DAY 4 — 05.01.2027 (Tuesday, 9:30 AM – 12:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s1-2024", "S1", "F", 4, "2027-01-05", "2027-01-06", [
            ["UCEST105", "Algorithmic Thinking with Python", "Common"]
        ], "12:00:00")

        // ====================================================================
        // SLOT A — POSTPONED (Originally 14.12.2026, Monday, 9:30 AM – 12:00 PM)
        // Uncomment and set the rescheduled openDate / closeDate once announced:
        // ====================================================================
        /*
        , ...buildSlotSubjects("s1-2024", "S1", "A", 5, "2027-01-XX", "2027-01-XX", [
            ["GAMAT101", "Mathematics for Information Science - 1", "Group A"],
            ["GDMAT101", "Mathematics for Life Science - 1", "Group D"],
            ["GYMAT101", "Mathematics for Electrical Science - 1 / Physical Science - 1", "Group B & C"]
        ], "12:00:00")
        */
    ];

    // ========================================================================
    // B.TECH S3 (R, S) NOVEMBER 2026 — 2024 SCHEME
    // ========================================================================
    const s3Nov2026Subjects = [
        // ====================================================================
        // SLOT A — EXAM DAY 1 — 24.11.2026 (Tuesday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "A", 1, "2026-11-24", "2026-11-25", [
            ["GAMAT301", "Mathematics for Information Science - 3", "Group A"],
            ["GDMAT301", "Mathematics for Life Science - 3", "Group D"],
            ["GYMAT301", "Mathematics for Physical Science - 3 / Electrical Science - 3", "Group B & C"]
        ]),

        // ====================================================================
        // SLOT B — EXAM DAY 2 — 26.11.2026 (Thursday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "B", 2, "2026-11-26", "2026-11-27", [
            ["PCCST302", "Theory of Computation", "CSE"],
            ["PCECT302", "Solid State Devices", "ECE"],
            ["PCEET302", "Circuits and Networks", "EEE"],
            ["PCMET302", "Mechanics of Solids", "ME"],
            ["PCCET302", "Fluid Mechanics", "CE"],
            ["PCITT302", "Computer Organisation and Architecture", "IT"],
            ["PCAET302", "Electronic Devices and Circuits", "AEI"],
            ["PCAGT302", "Strength of Materials & Theory of Structures", "AG"],
            ["PCAIT302", "Foundations of Artificial Intelligence", "AI"],
            ["PCAMT302", "Machine Learning - I", "AI & ML"],
            ["PCAOT302", "Engineering Thermodynamics", "AO"],
            ["PCAUT302", "Fluid Mechanics and Hydraulic Machines", "AU"],
            ["PCBBT302", "Biochemistry", "BT"],
            ["PCBMT302", "Analog Electronics", "BM"],
            ["PCBRT302", "Introduction to Robotics", "BR"],
            ["PCCBT302", "Fundamentals of Management", "CSBS"],
            ["PCCGT302", "Computer Networks and Protocols", "CG"],
            ["PCCHT302", "Particle Technology", "CH"],
            ["PCCPT302", "Microcontrollers and Embedded Systems", "EL / CP"],
            ["PCEBT302", "Electronic Devices & Circuits", "EB"],
            ["PCERT302", "Data Structures", "ER"],
            ["PCFTT302", "Food Thermodynamics and Process Calculations", "FT"],
            ["PCICT302", "Electronics Circuits and Network", "IC"],
            ["PCIET302", "Fluid Mechanics and Hydraulic Machines", "IE"],
            ["PCMRT302", "Electrical Machines & Drives", "MR"],
            ["PCMUT302", "Automotive Systems", "MU"],
            ["PCNST302", "Fluid Mechanics for Naval Architects", "NS"],
            ["PCPET302", "Solid Mechanics and Design", "PE"],
            ["PCPOT302", "Polymer Science", "PO"],
            ["PCRAT302", "Microcontrollers and Embedded Systems", "RA"],
            ["PCRUT302", "Solid Mechanics", "RU"],
            ["PCSFT302", "Fire Engineering Fundamentals", "SF"]
        ]),

        // ====================================================================
        // SLOT C — EXAM DAY 3 — 30.11.2026 (Monday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "C", 3, "2026-11-30", "2026-12-01", [
            ["PCCST303", "Data Structures and Algorithms", "CSE"],
            ["PCECT303", "Analog Circuits", "ECE"],
            ["PCEET303", "DC Machines and Transformers", "EEE"],
            ["PCMET303", "Fluid Mechanics and Machinery", "ME"],
            ["PCCET303", "Structural Analysis - I", "CE"],
            ["PCITT303", "Data Structures", "IT"],
            ["PCAET303", "Transducers and Measurements", "AEI"],
            ["PCAGT303", "Fluid Mechanics & Open Channel Hydraulics", "AG"],
            ["PCAOT303", "Mechanics of Aircraft Materials", "AO"],
            ["PCAUT303", "Automotive Chassis", "AU"],
            ["PCBBT303", "Microbiology", "BT"],
            ["PCBMT303", "Medical Physics", "BM"],
            ["PCBRT303", "Sensors and Actuators", "BR"],
            ["PCCHT303", "Chemical Engineering Thermodynamics", "CH"],
            ["PCCPT303", "Fundamentals of Cyber Physical Systems", "EL / CP"],
            ["PCCVT303", "Analysis of Structures", "CV"],
            ["PCEBT303", "Logic Circuits & Design", "EB"],
            ["PCEIT303", "Network Theory", "EIE"],
            ["PCEOT303", "Data Structures and Algorithms", "EO"],
            ["PCERT303", "Digital System Design Using Verilog", "ER"],
            ["PCFTT303", "Food Microbiology", "FT"],
            ["PCICT303", "Transducers and Measurements", "IC"],
            ["PCIET303", "Thermal Engineering", "IE"],
            ["PCMRT303", "Mechanics of Solids", "MR"],
            ["PCNST303", "Solid Mechanics for Naval Architects", "NS"],
            ["PCPET303", "Fluid and Thermal Sciences", "PE"],
            ["PCPOT303", "Latex Technology", "PO"],
            ["PCRAT303", "Robotic Manipulators and Workcell Design", "RA"],
            ["PCRUT303", "Materials and Manufacturing Processes", "RU"],
            ["PCSFT303", "Fluid Mechanics and Hydraulic Machines", "SF"]
        ]),

        // ====================================================================
        // SLOT D — EXAM DAY 4 — 02.12.2026 (Wednesday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "D", 4, "2026-12-02", "2026-12-03", [
            ["PBCST304", "Object Oriented Programming", "CSE"],
            ["PBECT304", "Logic Circuit Design", "ECE"],
            ["PBEET304", "Analog Electronics", "EEE"],
            ["PBMET304", "Manufacturing Processes", "ME"],
            ["PBCET304", "Surveying & Geomatics", "CE"],
            ["PBITT304", "Database Management System", "IT"],
            ["PBADT304", "Introduction to Data Science", "AI & DS"],
            ["PBAGT304", "Surface & Groundwater Hydrology", "AG"],
            ["PBAIT304", "Human Computer Interaction", "AI"],
            ["PBAOT304", "Fluid Mechanics", "AO"],
            ["PBAUT304", "Material Science and Metallurgy", "AU"],
            ["PBBBT304", "PBL1: Industrial Bioprocess Technology", "BT"],
            ["PBBMT304", "Digital Electronics", "BM"],
            ["PBBRT304", "Electronics Circuits & Logic Design", "BR"],
            ["PBCCT304", "Basic Concepts in Computer Networks", "CC"],
            ["PBCHT304", "Fluid and Particle Mechanics", "CH"],
            ["PBCMT304", "Concepts in Machine Learning", "AI & ML"],
            ["PBCPT304", "Analog and Digital Electronics", "EL / CP"],
            ["PBEBT304", "Biosensors & Transducers", "EB"],
            ["PBEIT304", "Sensors & Measurements", "EIE"],
            ["PBEOT304", "Digital Electronics and Logic System Design", "EO"],
            ["PBERT304", "Electronic Devices and Circuits", "ER"],
            ["PBFTT304", "Food Process Engineering", "FT"],
            ["PBICT304", "Design of Logic Circuits", "IC"],
            ["PBIET304", "Operations Management", "IE"],
            ["PBMRT304", "Analog Electronics", "MR"],
            ["PBNST304", "Ship Stability", "NS"],
            ["PBPET304", "Material Science and Engineering", "PE"],
            ["PBPOT304", "Biomedical & Biopolymers", "PO"],
            ["PBRAT304", "Analog and Digital Electronics", "RA"],
            ["PBRUT304", "Electronic Circuits and Logic Design", "RU"],
            ["PBSFT304", "Chemical Process Principles", "SF"]
        ]),

        // ====================================================================
        // SLOT F — EXAM DAY 5 — 05.12.2026 (Saturday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "F", 5, "2026-12-05", "2026-12-06", [
            ["GAEST305", "Digital Electronics & Logic Design", "Group A"],
            ["GNEST305", "Introduction to Artificial Intelligence and Data Science", "Common"]
        ]),

        // ====================================================================
        // SLOT G — EXAM DAY 6 — 08.12.2026 (Tuesday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s3-2024", "S3", "G", 6, "2026-12-08", "2026-12-09", [
            ["UCHUT346", "Economics for Engineers", "Common"],
            ["UCHUT347", "Engineering Ethics and Sustainable Development", "Common"]
        ])
    ];

    // ========================================================================
    // B.TECH S5 (R) NOVEMBER 2026 — 2024 SCHEME
    // ========================================================================
    const s5Nov2026Subjects = [
        // ====================================================================
        // SLOT A — EXAM DAY 1 — 23.11.2026 (Monday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s5-2024", "S5", "A", 1, "2026-11-23", "2026-11-24", [
            ["PCCST501", "Computer Networks", "CSE"],
            ["PCECT501", "Electromagnetics", "ECE"],
            ["PCEET501", "Power Generation, Transmission and Protection", "EEE"],
            ["PCMET501", "Dynamics of Machinery", "ME"],
            ["PCCET501", "Hydrology & Water Resources Engineering", "CE"],
            ["PCITT501", "Machine Learning", "IT"],
            ["PCAET501", "Control System Theory", "AEI"],
            ["PCAGT501", "Design of Farm Structures & Cost Estimation", "AG"],
            ["PCAMT501", "Introduction to Internet of Things", "AI & ML"],
            ["PCAOT501", "High Speed Aerodynamics", "AO"],
            ["PCAUT501", "Automobile Electrical and Electronics", "AU"],
            ["PCBBT501", "Heat Transfer Operation", "BT"],
            ["PCBMT501", "Biomedical Signal Processing", "BM"],
            ["PCBRT501", "Medical Robotics", "BR"],
            ["PCCCT501", "Applied Cryptography", "CC"],
            ["PCCGT501", "Foundations of Cryptography", "CG"],
            ["PCCHT501", "Mass Transfer Operation - II", "CH"],
            ["PCCPT501", "Control Systems", "EL / CP"],
            ["PCEBT501", "Hospital Engineering", "EB"],
            ["PCEOT501", "Microcontroller and Embedded Systems", "EO"],
            ["PCERT501", "Digital Signal Processing", "ER"],
            ["PCEVT501", "Digital CMOS Design", "EV"],
            ["PCFTT501", "Processing of Fruits and Vegetables", "FT"],
            ["PCICT501", "Classical Control Engineering", "IC"],
            ["PCIET501", "Data Analytics", "IE"],
            ["PCMRT501", "Linear Control Systems", "MR"],
            ["PCMUT501", "Automotive Electrical and Electronics Systems", "MU"],
            ["PCNST501", "Ship Dynamics", "NS"],
            ["PCPET501", "Industrial Engineering", "PE"],
            ["PCPOT501", "Rubbers – Science & Technology", "PO"],
            ["PCRAT501", "Control Systems", "RA"],
            ["PCRUT501", "Industrial Automation", "RU"],
            ["PCSFT501", "Structural Fire Safety and Design of Fire Protection Systems", "SF"]
        ]),

        // ====================================================================
        // SLOT B — EXAM DAY 2 — 27.11.2026 (Friday, 2:00 PM – 4:30 PM)
        // ====================================================================
        ...buildSlotSubjects("s5-2024", "S5", "B", 2, "2026-11-27", "2026-11-28", [
            ["PCCST502", "Design and Analysis of Algorithms", "CSE"],
            ["PCECT502", "Analog and Digital Communication", "ECE"],
            ["PCEET502", "Electromagnetic Theory", "EEE"],
            ["PCMET502", "Advanced Manufacturing Engineering", "ME"],
            ["PCCET502", "Transportation Engineering", "CE"],
            ["PCITT502", "Algorithm Analysis and Design", "IT"],
            ["PCADT502", "Robotics and Intelligent Systems", "AI & DS"],
            ["PCAET502", "Process Dynamics and Control", "AEI"],
            ["PCAGT502", "Thermodynamics & Heat Engines", "AG"],
            ["PCAIT502", "Recommendation System", "AI"],
            ["PCAOT502", "Aircraft Structures - II", "AO"],
            ["PCAUT502", "Theory of Machines", "AU"],
            ["PCBBT502", "Bioprocess Engineering", "BT"],
            ["PCBMT502", "Therapeutic Equipment", "BM"],
            ["PCBRT502", "Electrical Drives & Control Systems", "BR"],
            ["PCCAT502", "Introduction to Artificial Intelligence", "CA"],
            ["PCCCT502", "Network and System Security", "CC"],
            ["PCCHT502", "Chemical Reaction Engineering", "CH"],
            ["PCCPT502", "Introduction to Wireless Communication", "EL / CP"],
            ["PCEBT502", "Medical Imaging Techniques", "EB"],
            ["PCEOT502", "Power Electronics", "EO"],
            ["PCERT502", "Theory of Computation", "ER"],
            ["PCEVT502", "FPGA Based System Design", "EV"],
            ["PCFTT502", "Processing of Milk & Milk Products", "FT"],
            ["PCICT502", "Process Control Instrumentation", "IC"],
            ["PCIET502", "Supply Chain and Logistics Management", "IE"],
            ["PCMRT502", "Thermodynamics", "MR"],
            ["PCMUT502", "Heat and Mass Transfer", "MU"],
            ["PCNST502", "Ship Structures I", "NS"],
            ["PCPET502", "Sensors and Mechatronic Systems", "PE"],
            ["PCPOT502", "Polymer Processing", "PO"],
            ["PCRAT502", "Advanced Topics in Artificial Intelligence & Machine Learning", "RA"],
            ["PCRUT502", "Kinematics and Design of Machine Elements", "RU"],
            ["PCSFT502", "Qualitative and Quantitative Approach in Safety", "SF"]
        ], "16:30:00"),

        // ====================================================================
        // SLOT C — EXAM DAY 3 — 01.12.2026 (Tuesday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s5-2024", "S5", "C", 3, "2026-12-01", "2026-12-02", [
            ["PCCST503", "Machine Learning", "CSE"],
            ["PCECT503", "Control Systems", "ECE"],
            ["PCEET503", "Signals & Systems", "EEE"],
            ["PCMET503", "Heat and Mass Transfer", "ME"],
            ["PCCET503", "Environmental Engineering", "CE"],
            ["PCITT503", "Software Engineering", "IT"],
            ["PCAET503", "Power Electronics", "AEI"],
            ["PCAGT503", "Heat & Mass Transfer", "AG"],
            ["PCAIT503", "Web and Mobile Application for AI", "AI"],
            ["PCAOT503", "Air Breathing Propulsion", "AO"],
            ["PCAUT503", "Automotive Transmission", "AU"],
            ["PCBBT503", "Mass Transfer Operations", "BT"],
            ["PCBMT503", "Medical Imaging Techniques", "BM"],
            ["PCBRT503", "Power Electronics & Applications", "BR"],
            ["PCCBT503", "Computational Statistics", "CSBS"],
            ["PCCDT503", "Data Analytics", "CD"],
            ["PCCGT503", "Microprocessors and Microcontrollers for IoT", "CG"],
            ["PCCHT503", "Chemical Technology", "CH"],
            ["PCCMT503", "Deep Learning Concepts", "AI & ML"],
            ["PCCNT503", "Web Programming", "CN"],
            ["PCCPT503", "Electric Drives & Control", "EL / CP"],
            ["PCCVT503", "Foundation Engineering", "CV"],
            ["PCEBT503", "Therapeutic Equipments", "EB"],
            ["PCEOT503", "Power Systems", "EO"],
            ["PCERT503", "Microcontrollers and Interfacing", "ER"],
            ["PCEVT503", "VLSI Technology", "EV"],
            ["PCFTT503", "Food Safety & Quality Regulations", "FT"],
            ["PCICT503", "Industrial Instrumentation - II", "IC"],
            ["PCIET503", "Quality Engineering", "IE"],
            ["PCMRT503", "Industrial Hydraulics & Pneumatics", "MR"],
            ["PCMUT503", "Electric Vehicles - Drives and Control", "MU"],
            ["PCNST503", "Marine Engineering", "NS"],
            ["PCPET503", "Mechanical Measurements and Quality Control", "PE"],
            ["PCPOT503", "Polymer Machinery & Product Manufacturing", "PO"],
            ["PCRAT503", "Electric Drives & Control", "RA"],
            ["PCRUT503", "Electric Drives and Control", "RU"],
            ["PCSFT503", "Occupational Health, Hygiene and First Aid", "SF"]
        ]),

        // ====================================================================
        // SLOT D — EXAM DAY 4 — 03.12.2026 (Thursday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s5-2024", "S5", "D", 4, "2026-12-03", "2026-12-04", [
            ["PBCST504", "Microcontrollers", "CSE"],
            ["PBECT504", "Digital Signal Processing", "ECE"],
            ["PBEET504", "Microprocessor and Embedded Systems", "EEE"],
            ["PBMET504", "Management for Engineers", "ME"],
            ["PBCET504", "Foundation Engineering", "CE"],
            ["PBITT504", "Web Application Development", "IT"],
            ["PBADT504", "Big Data Analytics", "AI & DS"],
            ["PBAGT504", "Irrigation & Drainage Engineering", "AG"],
            ["PBAIT504", "Real Time Systems", "AI"],
            ["PBAOT504", "Heat Transfer", "AO"],
            ["PBAUT504", "Computer Aided Design and Manufacturing", "AU"],
            ["PBBBT504", "Enzyme Kinetics and Technology", "BT"],
            ["PBBMT504", "Analytical and Diagnostic Equipment", "BM"],
            ["PBBRT504", "Biomedical Signal Processing", "BR"],
            ["PBCAT504", "Advanced Graph Algorithms", "CA"],
            ["PBCBT504", "Operations Research", "CSBS"],
            ["PBCDT504", "Big Data Processing", "CD"],
            ["PBCGT504", "Software Engineering and Design Concepts", "CG"],
            ["PBCHT504", "Chemical Engineering Design - I", "CH"],
            ["PBCMT504", "Introduction to Computer Vision", "AI & ML"],
            ["PBCNT504", "Virtual Reality", "CN"],
            ["PBCPT504", "Fundamentals of Real Time Digital Signal Processing", "EL / CP"],
            ["PBCVT504", "Environmental Engineering II", "CV"],
            ["PBEBT504", "Introduction to Biomedical Signal Processing", "EB"],
            ["PBEOT504", "Database Management System", "EO"],
            ["PBERT504", "Database Management Systems", "ER"],
            ["PBEVT504", "Embedded System Design", "EV"],
            ["PBFTT504", "Food Additives and Flavorings", "FT"],
            ["PBICT504", "Microcontroller", "IC"],
            ["PBIET504", "Optimisation Techniques", "IE"],
            ["PBMRT504", "Signal Processing & Communication", "MR"],
            ["PBMUT504", "Mechanics of Machinery", "MU"],
            ["PBNST504", "Ship Design I", "NS"],
            ["PBPET504", "CAD/CAM/CAE", "PE"],
            ["PBPOT504", "Tyre Technology", "PO"],
            ["PBRAT504", "Robot Operating System", "RA"],
            ["PBRUT504", "Mobile Robotics", "RU"],
            ["PBSFT504", "Heat and Mass Transfer Operations", "SF"]
        ]),

        // ====================================================================
        // SLOT E — EXAM DAY 5 — 07.12.2026 (Monday, 1:30 PM – 4:00 PM)
        // ====================================================================
        ...buildSlotSubjects("s5-2024", "S5", "E", 5, "2026-12-07", "2026-12-08", [
            ["PECST521", "Software Project Management", "CSE"],
            ["PECST522", "Artificial Intelligence", "CSE"],
            ["PECST523", "Data Analytics", "CSE"],
            ["PECST524", "Data Compression", "CSE"],
            ["PECST525", "Data Mining", "CSE"],
            ["PECST527", "Computer Graphics & Multimedia", "CSE"],
            ["PECST595", "Advanced Graph Algorithms", "CSE"],
            ["PEECT521", "Biomedical Engineering", "ECE"],
            ["PEECT522", "Data Structures", "ECE"],
            ["PEECT523", "Sensors and Actuators", "ECE"],
            ["PEECT524", "ARM Architecture & Programming", "ECE"],
            ["PEECT525", "ARM Architecture Programming & Interfacing", "ECE"],
            ["PEECT526", "High Speed Digital Design", "ECE"],
            ["PEEET521", "Energy Storage Systems", "EEE"],
            ["PEEET522", "Electric Vehicles", "EEE"],
            ["PEEET523", "Digital System Design", "EEE"],
            ["PEEET526", "Data Structures", "EEE"],
            ["PEEET527", "Introduction to Machine Learning", "EEE"],
            ["PEEET528", "Computer Network Systems", "EEE"],
            ["PEMET521", "Computational Fluid Dynamics", "ME"],
            ["PEMET522", "Design for Manufacture and Assembly", "ME"],
            ["PEMET523", "Computer Aided Design and Analysis", "ME"],
            ["PEMET524", "Additive Manufacturing", "ME"],
            ["PEMET525", "Instrumentation and Control Systems", "ME"],
            ["PEMET526", "Energy Economics and Policy", "ME"],
            ["PEMET527", "Human Resources Management", "ME"],
            ["PEMET528", "Operations Research", "ME"],
            ["PECET521", "Advanced Structural Analysis", "CE"],
            ["PECET522", "Modern Construction Technology", "CE"],
            ["PECET523", "Open Channel Hydraulics", "CE"],
            ["PECET524", "Disaster Management", "CE"],
            ["PECET525", "Design of Prestressed Concrete", "CE"],
            ["PECET527", "Town Planning", "CE"],
            ["PEITT521", "Soft Computing", "IT"],
            ["PEITT522", "Internetworking Using TCP/IP", "IT"],
            ["PEITT523", "Cloud Computing", "IT"],
            ["PEITT524", "Data Mining and Warehousing", "IT"],
            ["PEITT525", "Formal Languages and Automata Theory", "IT"],
            ["PEADT522", "Business Analytics", "AI & DS"],
            ["PEADT523", "Information Systems", "AI & DS"],
            ["PEADT525", "Fundamentals of Digital Image Processing", "AI & DS"],
            ["PEAET521", "Data Communication", "AEI"],
            ["PEAET522", "Modern Processor Architecture", "AEI"],
            ["PEAET525", "VLSI System Design", "AEI"],
            ["PEAET526", "Biomedical Instrumentation", "AEI"],
            ["PEAET595", "Robotics and Automation", "AEI"],
            ["PEAGT521", "Remote Sensing & GIS", "AG"],
            ["PEAGT522", "Pump Engineering and Hydraulic Control", "AG"],
            ["PEAIT521", "Knowledge Engineering", "AI"],
            ["PEAIT522", "Healthcare Analytics", "AI"],
            ["PEAIT527", "Responsible Artificial Intelligence", "AI"],
            ["PEAMT595", "Operating System Concepts", "AI & ML"],
            ["PEAOT525", "Civil Aviation Regulations", "AO"],
            ["PEAOT527", "Airframe Maintenance and Repair", "AO"],
            ["PEAUT522", "Automotive Pollution and Testing", "AU"],
            ["PEAUT525", "Electric Drives and Controls for Automation", "AU"],
            ["PEBBT521", "Cancer Biology", "BT"],
            ["PEBBT522", "Bioethics and Safety", "BT"],
            ["PEBBT524", "Genetic Engineering", "BT"],
            ["PEBBT525", "Bio Separation Technology", "BT"],
            ["PEBMT523", "Radiological Equipments", "BM"],
            ["PEBMT524", "Implants & Prosthetic Engineering", "BM"],
            ["PEBMT525", "Artificial Neural Networks", "BM"],
            ["PEBMT526", "Fundamentals of BioMEMS and Microfluidics", "BM"],
            ["PEBRT525", "Artificial Intelligence for Robotics", "BR"],
            ["PECAT522", "Artificial Neural Networks Techniques", "CA"],
            ["PECBT525", "Managerial Economics", "CSBS"],
            ["PECCT521", "Network Fundamentals for Cloud", "CC"],
            ["PECCT522", "Block Chain and Crypto Currency", "CC"],
            ["PECCT523", "AI in Cyber Security", "CC"],
            ["PECCT524", "Advanced Industrial Cyber Security", "CC"],
            ["PECDT523", "Data Privacy and Security", "CD"],
            ["PECHT522", "Oil and Natural Gas Engineering", "CH"],
            ["PECHT523", "Polymer Technology", "CH"],
            ["PECHT524", "Project Engineering", "CH"],
            ["PECHT525", "Mathematical Methods in Process Engineering", "CH"],
            ["PECHT527", "Corrosion Engineering", "CH"],
            ["PECMT522", "Expert Systems", "AI & ML"],
            ["PECMT535", "Object Oriented Programming Concepts", "AI & ML"],
            ["PECNT529", "Visual Design and Communication", "CN"],
            ["PECPT521", "Sensor and Actuator Integration", "EL / CP"],
            ["PECPT525", "Cloud Computing", "EL / CP"],
            ["PEEBT524", "Biomedical Optics & Bio Photonics", "EB"],
            ["PEEBT525", "Artificial Neural Networks", "EB"],
            ["PEEBT526", "VLSI Design", "EB"],
            ["PEEOT521", "Modern Operating Systems", "EO"],
            ["PEERT521", "Wireless Sensor Networks", "ER"],
            ["PEERT522", "CMOS VLSI Design", "ER"],
            ["PEERT524", "Cloud Computing", "ER"],
            ["PEEVT521", "Analog and Digital Communication", "EV"],
            ["PEEVT523", "Graph Theory", "EV"],
            ["PEEVT527", "Real Time Operating Systems", "EV"],
            ["PEFTT522", "Nanotechnology in Food", "FT"],
            ["PEFTT524", "Sensory Evaluation of Food Products", "FT"],
            ["PEFTT528", "Food Fermentation Technology", "FT"],
            ["PEICT521", "Analytical Instrumentation", "IC"],
            ["PEICT522", "Biomedical Instrumentation", "IC"],
            ["PEIET521", "Advanced Manufacturing Processes", "IE"],
            ["PEIET525", "Additive Manufacturing and 3D Printing", "IE"],
            ["PEMRT521", "Power Electronics", "MR"],
            ["PEMRT522", "Design of Manufacture", "MR"],
            ["PEMRT525", "IoT & Applications", "MR"],
            ["PEMUT522", "Automotive Pollution and Control", "MU"],
            ["PEMUT523", "Tractors, Farm Equipments and Special Types of Vehicles", "MU"],
            ["PENST521", "Electrical Technology & Instrumentation", "NS"],
            ["PEPET524", "Logistics & Supply Chain Engineering", "PE"],
            ["PEPET525", "Design of Experiments and Statistical Analysis", "PE"],
            ["PEPOT525", "Polymer Electrolytes & Gels", "PO"],
            ["PERAT524", "Additive Manufacturing and 3D Printing", "RA"],
            ["PERUT521", "Artificial Intelligence for Robotics", "RU"],
            ["PERUT525", "Robot Operating System ROS", "RU"],
            ["PERUT526", "Industrial Engineering", "RU"],
            ["PESFT521", "Non-Destructive Testing Methods", "SF"],
            ["PESFT522", "Safety in Material Handling", "SF"],
            ["PESFT526", "Safety in Construction", "SF"]
        ])
    ];

    // ========================================================================
    // B.TECH S7 (R, S) NOVEMBER 2026 — 2019 SCHEME
    // ========================================================================
    const s7Nov2026Subjects = [
        // ====================================================================
        // SLOT A — EXAM DAY 1 — 23.11.2026 (Monday, 9:30 AM – 12:30 PM)
        // ====================================================================
        ...buildSlotSubjects("s7-2019", "S7", "A", 1, "2026-11-23", "2026-11-24", [
            ["CST401", "Artificial Intelligence", "CSE"],
            ["ECT401", "Microwaves and Antennas", "ECE"],
            ["EET401", "Advanced Control Systems", "EEE"],
            ["MET401", "Design of Machine Elements", "ME"],
            ["CET401", "Design of Steel Structures", "CE"],
            ["ITT401", "Data Analytics", "IT"],
            ["AET401", "Communication Engineering", "AEI"],
            ["AGT401", "Irrigation Engineering", "AG"],
            ["AIT401", "Foundations of Deep Learning", "AI"],
            ["AOT401", "Computational Aerodynamics", "AO"],
            ["AUT401", "Advanced IC Engines", "AU"],
            ["BMT401", "Principles of Medical Image Processing", "BM"],
            ["BTT401", "Process Equipment and Plant Design", "BT"],
            ["CCT401", "Ethical Hacking", "CC"],
            ["CDT401", "Concepts in Cloud Computing", "CD"],
            ["CGT401", "Arduino Programming", "CG"],
            ["CHT401", "Chemical Process Equipment Design I", "CH"],
            ["CIT401", "IoT Cloud Processing and Analytics", "CI"],
            ["CNT401", "Environmental Engineering II", "CN"],
            ["CXT401", "User Interface Software and Technology (UIST)", "CX"],
            ["EBT401", "Principles of Radio Diagnosis and Radiotherapy", "EB"],
            ["EOT401", "Control Systems", "EO"],
            ["ERT401", "CMOS VLSI Design", "ER"],
            ["EVT401", "Real Time Operating Systems", "EV"],
            ["FST401", "Safety in Petroleum and Petrochemical Industries", "FS"],
            ["FTT401", "Food Processing and Preservation", "FT"],
            ["ICT401", "PLC and DCS", "IC"],
            ["IET401", "Quality Engineering", "IE"],
            ["MPT401", "Machine Design", "MP"],
            ["MRT401", "Advanced Automation Systems", "MR"],
            ["MUT401", "Heat and Mass Transfer", "MU"],
            ["PET401", "Industrial Engineering", "PE"],
            ["POT401", "Polymer Testing", "PO"],
            ["RAT401", "Algorithms and Data Structures", "RA"],
            ["RIT401", "AI for Robotics", "RI"],
            ["SBT401", "Ship Design - II", "SB"]
        ], "12:30:00"),

        // ====================================================================
        // SLOT B — EXAM DAY 2 — 25.11.2026 (Wednesday, 9:30 AM – 12:30 PM)
        // ====================================================================
        ...buildSlotSubjects("s7-2019", "S7", "B", 2, "2026-11-25", "2026-11-26", [
            ["CST413", "Machine Learning", "CSE"],
            ["CST423", "Cloud Computing", "CSE"],
            ["CST433", "Security in Computing", "CSE"],
            ["CST443", "Model Based Software Development", "CSE"],
            ["CST463", "Web Programming", "CSE"],
            ["CST473", "Natural Language Processing", "CSE"],
            ["ECT413", "Optical Fiber Communication", "ECE"],
            ["ECT423", "Computer Networks", "ECE"],
            ["ECT433", "Opto-Electronic Devices", "ECE"],
            ["ECT443", "Instrumentation", "ECE"],
            ["ECT453", "Error Control Codes", "ECE"],
            ["ECT463", "Machine Learning", "ECE"],
            ["ECT473", "DSP Architectures", "ECE"],
            ["EET413", "Electric Drives", "EEE"],
            ["EET423", "Digital Control Systems", "EEE"],
            ["EET433", "Modern Operating Systems", "EEE"],
            ["EET443", "Data Structures", "EEE"],
            ["EET453", "Digital Signal Processing", "EEE"],
            ["EET463", "Illumination Technology", "EEE"],
            ["EET473", "Digital Protection of Power Systems", "EEE"],
            ["MET413", "Advanced Methods in Nondestructive Testing", "ME"],
            ["MET423", "Optimization Techniques and Applications", "ME"],
            ["MET443", "Aerospace Engineering", "ME"],
            ["MET453", "Hybrid and Electric Vehicles", "ME"],
            ["MET463", "Operations Management", "ME"],
            ["MET473", "Air Conditioning and Refrigeration", "ME"],
            ["CET413", "Prestressed Concrete", "CE"],
            ["CET423", "Ground Improvement Techniques", "CE"],
            ["CET433", "Highway Materials and Design", "CE"],
            ["CET443", "Applied Hydrology", "CE"],
            ["CET453", "Construction Planning and Management", "CE"],
            ["CET463", "Advanced Environmental Engineering", "CE"],
            ["CET473", "Optimisation Techniques in Civil Engineering", "CE"],
            ["ITT413", "Mobile Computing", "IT"],
            ["ITT423", "Artificial Intelligence", "IT"],
            ["ITT433", "Object Oriented Modeling and Design", "IT"],
            ["ITT443", "Advanced Database Management Systems", "IT"],
            ["ITT453", "Machine Learning", "IT"],
            ["ADT453", "Information Extraction and Retrieval", "AI & DS"],
            ["AET423", "SCADA and Distributed Control System", "AEI"],
            ["AET433", "Electromagnetic Interference and Compatibility", "AEI"],
            ["AET473", "Data Structures and Algorithms", "AEI"],
            ["AGT433", "Remote Sensing and GIS in Agriculture", "AG"],
            ["AGT443", "Agriculture Waste Management", "AG"],
            ["AIT453", "Game Programming", "AI"],
            ["AOT413", "Experimental Stress Analysis", "AO"],
            ["AOT433", "Actuators and Controls in Aircraft", "AO"],
            ["AOT443", "Fatigue and Fracture Mechanics", "AO"],
            ["AOT453", "Wind Tunnel Techniques", "AO"],
            ["AOT463", "Aerospace Engineering and Navigation Instrumentation", "AO"],
            ["AUT413", "Alternate Energy Sources for Automobile", "AU"],
            ["BMT443", "Clinical Engineering", "BM"],
            ["BMT473", "Biomedical Optics and Biophotonics", "BM"],
            ["BTT423", "Genetic Engineering", "BT"],
            ["BTT433", "Proteomics and Protein Engineering", "BT"],
            ["BTT443", "Bio Nanotechnology", "BT"],
            ["CBT433", "HR Management", "CSBS"],
            ["CCT423", "Intrusion Detection and Prevention System", "CC"],
            ["CCT433", "Cloud Computing and Security", "CC"],
            ["CDT423", "Concepts in Artificial Intelligence", "CD"],
            ["CGT423", "Foundations of Network Forensics", "CG"],
            ["CHT413", "Food Processing and Technology", "CH"],
            ["CHT433", "Process Modelling and Simulation", "CH"],
            ["CHT443", "Corrosion Engineering", "CH"],
            ["CHT453", "Project Engineering", "CH"],
            ["CIT433", "Embedded Systems", "CI"],
            ["CMT453", "Fundamentals of Business Analytics", "AI & ML"],
            ["CNT413", "Industrial Water Pollution Control", "CN"],
            ["CNT423", "Environmental Health and Safety", "CN"],
            ["CXT433", "Video Editing", "CX"],
            ["CXT453", "Design Process and Perspective", "CX"],
            ["EBT433", "Telemedicine", "EB"],
            ["EBT463", "Computational Methods in Biomedical Engineering", "EB"],
            ["EBT473", "Biomedical Optics and Biophotonics", "EB"],
            ["EOT413", "Real Time Operating Systems", "EO"],
            ["EOT423", "Energy Management", "EO"],
            ["ERT423", "Introduction to Biomedical Signal Processing", "ER"],
            ["ERT433", "Hybrid and Electric Vehicles", "ER"],
            ["ERT443", "Formal Languages and Automata Theory", "ER"],
            ["EVT413", "ARM Architecture and Programming", "EV"],
            ["EVT443", "Instrumentation", "EV"],
            ["FST463", "Safety in Material Handling", "FS"],
            ["FTT413", "Food Packaging Technology", "FT"],
            ["FTT433", "Non Thermal Processing", "FT"],
            ["FTT453", "Meat and Fish Processing Technology", "FT"],
            ["FTT463", "Post Harvest Physiology and Spoilage in Food", "FT"],
            ["ICT423", "Industrial Process Control", "IC"],
            ["ICT443", "Refinery Instrumentation", "IC"],
            ["ICT473", "Corrosion Control", "IC"],
            ["IET423", "Enterprise Resource Planning", "IE"],
            ["MRT433", "Renewable Energy", "MR"],
            ["MRT443", "Manufacturing Technology", "MR"],
            ["MRT453", "Entrepreneurship", "MR"],
            ["MUT423", "Vehicle Performance and Testing", "MU"],
            ["MUT433", "Tractors and Farm Equipments", "MU"],
            ["MUT463", "Automotive Testing Equipments", "MU"],
            ["PET413", "Nonconventional Machining", "PE"],
            ["PET433", "TQM", "PE"],
            ["PET453", "Failure of Materials", "PE"],
            ["POT453", "Project Engineering", "PO"],
            ["RAT413", "Mobile Robotics", "RA"],
            ["RAT423", "PLC and Distributed Control Systems", "RA"],
            ["RAT433", "Theory of Elasticity", "RA"],
            ["RAT453", "Tribology", "RA"],
            ["RIT413", "Mobile Robotics", "RI"],
            ["SBT443", "Ship Production", "SB"]
        ], "12:30:00"),

        // ====================================================================
        // SLOT C — EXAM DAY 3 — 27.11.2026 (Friday, 9:30 AM – 12:30 PM)
        // ====================================================================
        ...buildSlotSubjects("s7-2019", "S7", "C", 3, "2026-11-27", "2026-11-28", [
            ["CST415", "Introduction to Mobile Computing", "CSE"],
            ["CST425", "Introduction to Deep Learning", "CSE"],
            ["CST435", "Computer Graphics", "CSE"],
            ["CST445", "Python for Engineers", "CSE"],
            ["CST455", "Object Oriented Concepts", "CSE"],
            ["ECT415", "Mechatronics", "ECE"],
            ["ECT425", "Biomedical Instrumentation", "ECE"],
            ["ECT435", "Electronic Hardware for Engineers", "ECE"],
            ["ECT445", "IoT and Applications", "ECE"],
            ["EET435", "Renewable Energy Systems", "EEE"],
            ["EET445", "Electric Vehicles", "EEE"],
            ["EET455", "Energy Management", "EEE"],
            ["MET415", "Introduction to Business Analytics", "ME"],
            ["MET425", "Quantitative Techniques for Engineers", "ME"],
            ["MET435", "Automotive Technology", "ME"],
            ["MET445", "Renewable Energy Engineering", "ME"],
            ["MET455", "Quality Engineering and Management", "ME"],
            ["CET415", "Environmental Impact Assessment", "CE"],
            ["CET425", "Applied Earth Systems", "CE"],
            ["CET445", "Natural Disasters and Mitigation", "CE"],
            ["CET455", "Environmental Health and Safety", "CE"],
            ["CET465", "Geoinformatics", "CE"],
            ["ITT415", "Web Designing", "IT"],
            ["ITT435", "Free and Open Source Software", "IT"],
            ["AET425", "Biomedical Engineering", "AEI"],
            ["AET445", "Robotics and Industrial Automation", "AEI"],
            ["AGT445", "Food Plant Design and Management", "AG"],
            ["AOT435", "Flight Against Gravity", "AO"],
            ["AUT425", "Hybrid and Electric Vehicles", "AU"],
            ["BMT415", "Biomedical Instrumentation", "BM"],
            ["BMT425", "Medical Imaging and Image Processing", "BM"],
            ["BMT435", "Artificial Organs and Implants", "BM"],
            ["BTT435", "Sustainable Energy Process", "BT"],
            ["BTT445", "Occupational Health and General Safety", "BT"],
            ["CHT415", "Energy Technology and Energy Management", "CH"],
            ["CHT435", "Process Safety Engineering", "CH"],
            ["EBT415", "Biomedical Instrumentation", "EB"],
            ["ERT427", "Robotics and Automation", "ER"],
            ["ERT455", "Concepts in Machine Learning", "ER"],
            ["FST425", "Safety in Construction Industry", "FS"],
            ["FTT415", "Food Process Engineering", "FT"],
            ["ICT415", "Environmental Instrumentation", "IC"],
            ["ICT425", "Industrial Instrumentation", "IC"],
            ["IET435", "System Simulation", "IE"],
            ["MPT415", "Product Development and Design", "MP"],
            ["MPT445", "Industrial Psychology and Organisational Behaviour", "MP"],
            ["MRT415", "Basics of Robotics and Automation", "MR"],
            ["MTT425", "Non Destructive Testing and Failure Analysis", "MT"],
            ["MUT425", "Hybrid and Electric Vehicles", "MU"],
            ["PET425", "Contemporary Materials", "PE"],
            ["PET435", "Flight Against Gravity", "PE"],
            ["RAT415", "Fundamentals of Robotics", "RA"],
            ["RIT415", "Fundamentals of Robotics", "RI"],
            ["SBT435", "Marine Materials and Corrosion", "SB"]
        ], "12:30:00"),

        // ====================================================================
        // SLOT D — EXAM DAY 4 — 02.12.2026 (Wednesday, 9:30 AM – 12:30 PM)
        // ====================================================================
        ...buildSlotSubjects("s7-2019", "S7", "D", 4, "2026-12-02", "2026-12-03", [
            ["MCN401", "Industrial Safety Engineering", "Common"]
        ], "12:30:00")
    ];

    window.KTU_POLL_EXAMS = [
        {
            id: "btech-s1-2024",
            title: "B.Tech S1 (R, S) December 2026 — 2024 Scheme Exam Review",
            semester: "S1",
            course: "B.Tech",
            scheme: "2024 Scheme",
            type: "Regular / Supply",
            subjects: s1Dec2026Subjects
        },
        {
            id: "btech-s3-2024",
            title: "B.Tech S3 (R, S) November 2026 — 2024 Scheme Exam Review",
            semester: "S3",
            course: "B.Tech",
            scheme: "2024 Scheme",
            type: "Regular / Supply",
            subjects: s3Nov2026Subjects
        },
        {
            id: "btech-s5-2024",
            title: "B.Tech S5 (R) November 2026 — 2024 Scheme Exam Review",
            semester: "S5",
            course: "B.Tech",
            scheme: "2024 Scheme",
            type: "Regular",
            subjects: s5Nov2026Subjects
        },
        {
            id: "btech-s7-2019",
            title: "B.Tech S7 (R, S) November 2026 — 2019 Scheme Exam Review",
            semester: "S7",
            course: "B.Tech",
            scheme: "2019 Scheme",
            type: "Regular / Supply",
            subjects: s7Nov2026Subjects
        }
    ];
})();
