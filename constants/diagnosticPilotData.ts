export type DiagnosticDifficulty = 'Easy' | 'Easy-Medium' | 'Medium' | 'Hard';
export type DiagnosticRole =
  | 'Prerequisite Probe'
  | 'Core Chapter'
  | 'Time Trap'
  | 'Coverage Probe';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface DiagnosticQuestion {
  id: string;
  number: number;
  subTopic: string;
  difficulty: DiagnosticDifficulty;
  role: DiagnosticRole;
  expectedTimeSec: number;
  question: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
  distractorMap: Partial<Record<OptionKey, string>>;
}

export interface DiagnosticTestBlueprint {
  id: string;
  title: string;
  classLevel: number;
  subject: string;
  chapter: string;
  durationMinutes: number;
  subTopics: string[];
  questions: DiagnosticQuestion[];
}

export const EMI_DIAGNOSTIC_PILOT: DiagnosticTestBlueprint = {
  id: 'phy_c12_emi_pilot_v1',
  title: 'Electromagnetic Induction — Diagnostic Pilot',
  classLevel: 12,
  subject: 'Physics',
  chapter: 'Electromagnetic Induction',
  durationMinutes: 25,
  subTopics: [
    "Magnetic Flux & Faraday's Law",
    "Lenz's Law & Induced Current Direction",
    'Motional EMF & Induced Electric Fields',
    'Self & Mutual Inductance',
    'RL Circuit Transients & Energy Storage',
  ],
  questions: [
    {
      id: 'emi_q01',
      number: 1,
      subTopic: "Magnetic Flux & Faraday's Law",
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 45,
      question:
        'A uniform magnetic field B = 0.4 T passes through a circular loop of radius 0.1 m. If the plane of the loop makes an angle of 30° with the magnetic field lines, what is the magnetic flux through the loop?',
      options: {
        A: '2.0 × 10⁻³ Wb',
        B: '6.28 × 10⁻³ Wb',
        C: '1.09 × 10⁻² Wb',
        D: '1.26 × 10⁻² Wb',
      },
      correctOption: 'B',
      explanation: 'Φ = B · A · cos(60°) = 0.4 × π(0.1)² × 0.5 = 6.28 × 10⁻³ Wb.',
      distractorMap: {
        A: 'Used sin(30°) or 30° directly with wrong area factor',
        C: 'Used B·A·cos(30°), confusing plane angle with area-normal angle',
        D: 'Ignored angle completely and calculated maximum flux B·A',
      },
    },
    {
      id: 'emi_q02',
      number: 2,
      subTopic: "Magnetic Flux & Faraday's Law",
      difficulty: 'Easy-Medium',
      role: 'Core Chapter',
      expectedTimeSec: 60,
      question:
        'The magnetic flux through a coil perpendicular to its plane varies with time as Φ(t) = (4t³ + 2t² − 6t + 5) mWb. What is the magnitude of the induced EMF at t = 2 s?',
      options: {
        A: '46 mV',
        B: '50 mV',
        C: '56 mV',
        D: '62 mV',
      },
      correctOption: 'B',
      explanation: '|dΦ/dt| = |12t² + 4t − 6|; at t = 2 s: 48 + 8 − 6 = 50 mV.',
      distractorMap: {
        A: 'Differentiation error or dropped linear term',
        C: 'Sign error on linear term (+6 instead of −6) or added constant',
        D: 'Computed average flux Φ(2)/2 instead of instantaneous derivative dΦ/dt',
      },
    },
    {
      id: 'emi_q03',
      number: 3,
      subTopic: "Lenz's Law & Induced Current Direction",
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 60,
      question:
        'A bar magnet falls vertically along the axis of an open conducting ring with a small cut. Compared to the acceleration due to gravity g, the acceleration of the falling magnet is:',
      options: {
        A: 'less than g while entering, greater than g while leaving',
        B: 'strictly equal to g throughout the motion',
        C: 'less than g throughout the entire fall',
        D: 'greater than g due to field gradient acceleration',
      },
      correctOption: 'B',
      explanation: 'An open cut prevents induced current from circulating, so no opposing magnetic force acts.',
      distractorMap: {
        A: "Misapplied Lenz's law attraction/repulsion on an open loop",
        C: 'Assumed induced EMF produces opposing force even without a closed current path',
        D: 'Confused conductive ring with ferromagnetic attraction',
      },
    },
    {
      id: 'emi_q04',
      number: 4,
      subTopic: 'Motional EMF & Induced Electric Fields',
      difficulty: 'Hard',
      role: 'Time Trap',
      expectedTimeSec: 180,
      question:
        'A conducting rod of length 0.5 m and mass 0.2 kg slides down frictionless parallel rails inclined at 30° to the horizontal in a uniform vertical magnetic field B = 0.8 T. The rails are connected by a 2.0 Ω resistor. What is the terminal velocity of the rod? (Take g = 10 m/s²)',
      options: {
        A: '12.5 m/s',
        B: '16.7 m/s',
        C: '8.33 m/s',
        D: '25.0 m/s',
      },
      correctOption: 'B',
      explanation: 'v = mg·sin(30°)·R / (B²L²cos²(30°)) = (1.0 × 2.0) / (0.64 × 0.25 × 0.75) = 16.7 m/s.',
      distractorMap: {
        A: 'Swapped sin(30°) and cos(30°) in motional EMF / magnetic force projection',
        C: 'Forgot to square cos(30°) when projecting both EMF and retarding force',
        D: 'Ignored inclination angle in the magnetic braking force expression',
      },
    },
    {
      id: 'emi_q05',
      number: 5,
      subTopic: 'Motional EMF & Induced Electric Fields',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 75,
      question:
        'A non-conducting disc of radius R has a uniform surface charge density σ. A uniform magnetic field perpendicular to the plane of the disc changes at a constant rate dB/dt. What is the magnitude of the torque exerted on the disc?',
      options: {
        A: '(π/2) · σ · R⁴ · (dB/dt)',
        B: '(π/4) · σ · R⁴ · (dB/dt)',
        C: '(π/3) · σ · R⁴ · (dB/dt)',
        D: 'π · σ · R⁴ · (dB/dt)',
      },
      correctOption: 'B',
      explanation: 'E(r) = (r/2)(dB/dt); τ = ∫ r·E·(2πσr dr) = πσ(dB/dt) ∫₀ᴿ r³ dr = (π/4)σR⁴(dB/dt).',
      distractorMap: {
        A: 'Integrated r² instead of r³ across the disc radius',
        C: 'Used wrong geometric integration factor (1/3 instead of 1/4)',
        D: 'Missed both 1/2 from induced E-field and 1/2 from radial integration',
      },
    },
    {
      id: 'emi_q06',
      number: 6,
      subTopic: 'RL Circuit Transients & Energy Storage',
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 45,
      question:
        'In a circuit where current is driven against a back-EMF, the rate at which work is done by the battery to establish a steady current across an ideal inductor is proportional to:',
      options: {
        A: 'the product of instantaneous current and its rate of change',
        B: 'the instantaneous value of current squared',
        C: 'the rate of change of current alone',
        D: 'the product of inductance and total resistance',
      },
      correctOption: 'A',
      explanation: 'Instantaneous power P = e · i = L · i · (di/dt).',
      distractorMap: {
        B: 'Confused instantaneous power P with stored magnetic energy ½LI²',
        C: 'Confused power P = e·i with induced EMF e = L(di/dt)',
        D: 'Confused rate of work with RL time constant L/R',
      },
    },
    {
      id: 'emi_q07',
      number: 7,
      subTopic: 'Motional EMF & Induced Electric Fields',
      difficulty: 'Medium',
      role: 'Coverage Probe',
      expectedTimeSec: 60,
      question:
        "A square loop of side 'a' moves with uniform velocity v into a region of uniform magnetic field perpendicular to its plane. The plot of induced EMF in the loop as a function of entry displacement x is best described as:",
      options: {
        A: 'zero until entry, then linear increase with x until fully inside',
        B: 'constant non-zero while entering, dropping abruptly to zero once inside',
        C: 'parabolic increase during entry, remaining constant once inside',
        D: 'exponential decay during entry, stabilizing at a non-zero constant inside',
      },
      correctOption: 'B',
      explanation: 'While entering, dΦ/dt = B·a·v (constant); once fully inside, flux is constant so EMF = 0.',
      distractorMap: {
        A: 'Confused magnetic flux Φ(x) (linear) with induced EMF dΦ/dt (constant)',
        C: 'Confused energy dissipation with induced EMF',
        D: 'Confused spatial boundary transit with RL exponential decay',
      },
    },
    {
      id: 'emi_q08',
      number: 8,
      subTopic: 'Self & Mutual Inductance',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 75,
      question:
        'An air-core solenoid of length 50 cm and cross-sectional area 20 cm² has 500 turns. What is its self-inductance? (Take μ₀ = 4π × 10⁻⁷ T·m/A)',
      options: {
        A: '1.26 mH',
        B: '2.51 mH',
        C: '0.63 mH',
        D: '12.6 mH',
      },
      correctOption: 'A',
      explanation: 'L = μ₀N²A / l = (4π × 10⁻⁷ × 250000 × 20 × 10⁻⁴) / 0.5 = 1.26 mH.',
      distractorMap: {
        B: 'Forgot to divide by length l = 0.5 m (or doubled value)',
        C: 'Halved answer or miscalculated N²',
        D: 'Unit conversion error: converted cm² using 10⁻² instead of 10⁻⁴',
      },
    },
    {
      id: 'emi_q09',
      number: 9,
      subTopic: 'RL Circuit Transients & Energy Storage',
      difficulty: 'Hard',
      role: 'Time Trap',
      expectedTimeSec: 180,
      question:
        'An inductor of L = 4.0 H and resistance 6.0 Ω is connected across a 12 V battery of zero internal resistance. At the instant when the rate of increase of current is 1.5 A/s, what is the power dissipated as heat in the resistor?',
      options: {
        A: '6.0 W',
        B: '12.0 W',
        C: '18.0 W',
        D: '24.0 W',
      },
      correctOption: 'A',
      explanation: 'V − L(di/dt) = iR → 12 − 4(1.5) = 6 V → i = 1 A; P_heat = i²R = 1² × 6 = 6.0 W.',
      distractorMap: {
        B: 'Calculated total battery power V·i = 12 W instead of resistor heat i²R',
        C: 'Incorrectly subtracted back-EMF from current',
        D: 'Used steady-state current i = V/R = 2 A instead of instantaneous current',
      },
    },
    {
      id: 'emi_q10',
      number: 10,
      subTopic: 'Self & Mutual Inductance',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 75,
      question:
        'A small circular coil of radius r₁ is placed at the centre of a much larger circular coil of radius r₂ (r₁ ≪ r₂), coplanar with it. The mutual inductance M of the pair is proportional to:',
      options: {
        A: 'r₁ / r₂',
        B: 'r₁² / r₂',
        C: 'r₁ / r₂²',
        D: 'r₁² / r₂²',
      },
      correctOption: 'B',
      explanation: 'B_large = μ₀I / (2r₂); Φ_small = B_large · πr₁² ⇒ M ∝ r₁² / r₂.',
      distractorMap: {
        A: 'Assumed mutual inductance scales linearly with radius ratio r₁/r₂',
        C: 'Inverted magnetic field and area dependencies',
        D: 'Assumed M scales with dimensionless ratio of areas r₁²/r₂²',
      },
    },
    {
      id: 'emi_q11',
      number: 11,
      subTopic: 'Self & Mutual Inductance',
      difficulty: 'Medium',
      role: 'Coverage Probe',
      expectedTimeSec: 60,
      question:
        'Two inductors of self-inductances L₁ = 4 mH and L₂ = 9 mH are connected in series such that their magnetic fluxes aid each other. If the coefficient of coupling k between them is 0.5, what is the equivalent inductance of the combination?',
      options: {
        A: '13 mH',
        B: '16 mH',
        C: '19 mH',
        D: '25 mH',
      },
      correctOption: 'C',
      explanation: 'M = k√(L₁L₂) = 0.5 × 6 = 3 mH; L_eq = L₁ + L₂ + 2M = 4 + 9 + 6 = 19 mH.',
      distractorMap: {
        A: 'Added L₁ + L₂ and ignored mutual inductance M',
        B: 'Used L₁ + L₂ + M instead of L₁ + L₂ + 2M',
        D: 'Assumed perfect coupling k = 1 instead of k = 0.5',
      },
    },
    {
      id: 'emi_q12',
      number: 12,
      subTopic: 'RL Circuit Transients & Energy Storage',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 60,
      question:
        'An ideal inductor of 200 mH stores 0.256 J of magnetic energy. How long will it take for a constant voltage of 4.0 V applied across it to establish this energy starting from rest?',
      options: {
        A: '0.04 s',
        B: '0.08 s',
        C: '0.16 s',
        D: '0.32 s',
      },
      correctOption: 'B',
      explanation: 'U = ½LI² → 0.256 = 0.1·I² → I = 1.6 A; Δt = L·I / V = (0.2 × 1.6) / 4.0 = 0.08 s.',
      distractorMap: {
        A: 'Dropped factor of 2 when solving U = ½LI²',
        C: 'Multiplied by 2 instead of dividing during voltage-time step',
        D: 'Forgot to divide L·I by applied voltage V = 4.0 V',
      },
    },
    {
      id: 'emi_q13',
      number: 13,
      subTopic: 'Self & Mutual Inductance',
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 45,
      question:
        'Which of the following combinations of base SI units corresponds to the Henry (unit of inductance)?',
      options: {
        A: 'kg · m² · s⁻² · A⁻¹',
        B: 'kg · m² · s⁻² · A⁻²',
        C: 'kg · m · s⁻² · A⁻²',
        D: 'kg · m² · s⁻³ · A⁻²',
      },
      correctOption: 'B',
      explanation: 'H = V·s/A = (J/C)·(s/A) = kg·m²·s⁻²·A⁻².',
      distractorMap: {
        A: 'Confused Henry with Weber (magnetic flux = kg·m²·s⁻²·A⁻¹)',
        C: 'Missing one power of length (m instead of m²)',
        D: 'Confused Henry with Ohm (resistance = kg·m²·s⁻³·A⁻²)',
      },
    },
    {
      id: 'emi_q14',
      number: 14,
      subTopic: "Lenz's Law & Induced Current Direction",
      difficulty: 'Easy-Medium',
      role: 'Core Chapter',
      expectedTimeSec: 50,
      question:
        'A metallic ring is held horizontally and a magnet is dropped through it with its North pole pointing downwards. The acceleration of the falling magnet while it is inside the ring at its exact geometric center is:',
      options: {
        A: 'equal to g',
        B: 'less than g',
        C: 'greater than g',
        D: 'equal to zero',
      },
      correctOption: 'A',
      explanation: 'At the exact center by symmetry, flux is maximum so dΦ/dt = 0, induced current = 0, and a = g.',
      distractorMap: {
        B: "Over-generalized Lenz's braking without checking dΦ/dt = 0 at center",
        C: 'Assumed attractive pull toward the ring base',
        D: 'Confused zero magnetic force with zero acceleration',
      },
    },
    {
      id: 'emi_q15',
      number: 15,
      subTopic: 'RL Circuit Transients & Energy Storage',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 45,
      question:
        'The time constant of an RL circuit consisting of an inductor of 50 mH and a resistor of 10 Ω is:',
      options: {
        A: '5.0 ms',
        B: '2.0 ms',
        C: '500 ms',
        D: '0.2 ms',
      },
      correctOption: 'A',
      explanation: 'τ = L / R = 50 mH / 10 Ω = 5.0 ms.',
      distractorMap: {
        B: 'Inverted time-constant formula (R/L instead of L/R)',
        C: 'Multiplied L × R instead of dividing L / R',
        D: 'Decimal/milli prefix conversion error',
      },
    },
    {
      id: 'emi_q16',
      number: 16,
      subTopic: "Magnetic Flux & Faraday's Law",
      difficulty: 'Easy-Medium',
      role: 'Core Chapter',
      expectedTimeSec: 45,
      question:
        'If the current in a coil changes from +2.0 A to −2.0 A in 0.05 s, an EMF of 8.0 V is induced in it. What is the self-inductance of the coil?',
      options: {
        A: '0.05 H',
        B: '0.10 H',
        C: '0.20 H',
        D: '0.40 H',
      },
      correctOption: 'B',
      explanation: '|e| = L·|Δi/Δt| → 8.0 = L × (4.0 / 0.05) = 80L → L = 0.10 H.',
      distractorMap: {
        A: 'Used Δi = 2.0 A instead of 4.0 A (missed sign reversal from +2 to −2)',
        C: 'Doubled inductance or misapplied Δt',
        D: 'Divided EMF by Δi without factoring in Δt = 0.05 s',
      },
    },
    {
      id: 'emi_q17',
      number: 17,
      subTopic: 'Motional EMF & Induced Electric Fields',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 40,
      question:
        'A straight metal rod of length 2.0 m is moved horizontally at a speed of 10 m/s perpendicular to a uniform magnetic field of 0.3 T. The induced EMF across the rod is:',
      options: {
        A: '3.0 V',
        B: '6.0 V',
        C: '12.0 V',
        D: '1.5 V',
      },
      correctOption: 'B',
      explanation: 'e = B · v · L = 0.3 × 10 × 2.0 = 6.0 V.',
      distractorMap: {
        A: 'Forgot length L = 2.0 m (calculated B·v only)',
        C: 'Multiplied by extra factor of 2',
        D: 'Divided by 2 confusing linear motion with rotating rod formula ½BωL²',
      },
    },
    {
      id: 'emi_q18',
      number: 18,
      subTopic: 'RL Circuit Transients & Energy Storage',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 35,
      question:
        'The magnetic energy stored in an inductor of inductance 4.0 H carrying a steady direct current of 3.0 A is:',
      options: {
        A: '12.0 J',
        B: '18.0 J',
        C: '36.0 J',
        D: '6.0 J',
      },
      correctOption: 'B',
      explanation: 'U = ½LI² = 0.5 × 4.0 × 3.0² = 18.0 J.',
      distractorMap: {
        A: 'Used U = L·I instead of ½LI²',
        C: 'Forgot the ½ factor (calculated L·I²)',
        D: 'Used ½L·I without squaring the current',
      },
    },
  ],
};

export const CS_DIAGNOSTIC_PILOT: DiagnosticTestBlueprint = {
  id: 'cs_c12_full_pilot_v1',
  title: 'Class 12 Computer Science — Diagnostic Pilot',
  classLevel: 12,
  subject: 'Computer Science',
  chapter: 'Full Syllabus Core (C++, DS, Web, PHP, SQL)',
  durationMinutes: 25,
  subTopics: [
    'C++ Structures, OOP & Pointers',
    'Data Structures (Stack)',
    'HTML & Web Hosting',
    'JavaScript',
    'PHP',
    'SQL & Databases',
  ],
  questions: [
    {
      id: 'cs_q01',
      number: 1,
      subTopic: 'C++ Structures, OOP & Pointers',
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 30,
      question: 'The keyword used to define a structure data type in C++ is:',
      options: {
        A: 'structure',
        B: 'struct',
        C: 'record',
        D: 'class',
      },
      correctOption: 'B',
      explanation: 'In C++, a user-defined structure is declared using the keyword `struct`.',
      distractorMap: {
        A: 'Wrote full English word `structure` instead of C++ keyword `struct`',
        C: 'Confused C++ structure keyword with database/Pascal `record`',
        D: 'Confused `struct` with `class` keyword in OOP',
      },
    },
    {
      id: 'cs_q02',
      number: 2,
      subTopic: 'C++ Structures, OOP & Pointers',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 50,
      question:
        'Given `int num = 5;`, which C++ statement correctly declares a pointer variable `p` and stores the address of `num` into it?',
      options: {
        A: 'int *p = num;',
        B: 'int p = &num;',
        C: 'int *p = &num;',
        D: 'int &p = *num;',
      },
      correctOption: 'C',
      explanation: '`int *p` declares an integer pointer and `&num` retrieves the memory address of `num`.',
      distractorMap: {
        A: 'Forgot address-of operator `&` when assigning variable to pointer',
        B: 'Forgot `*` in pointer declaration (`p` is a normal int, not a pointer)',
        D: 'Swapped dereference `*` and address-of `&` operators',
      },
    },
    {
      id: 'cs_q03',
      number: 3,
      subTopic: 'JavaScript',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 65,
      question:
        'What are the outputs of these three JavaScript expressions in order?\n(a) isNaN("254")   (b) "Covid-19".charAt(3)   (c) "MASK".toUpperCase()',
      options: {
        A: 'true, "i", "MASK"',
        B: 'false, "v", "MASK"',
        C: 'false, "i", "MASK"',
        D: 'true, "v", "mask"',
      },
      correctOption: 'C',
      explanation:
        'isNaN("254") converts numeric string to 254 → false; 0-based index 3 of "Covid-19" is "i"; "MASK".toUpperCase() stays "MASK".',
      distractorMap: {
        A: 'Assumed quotes around "254" automatically make isNaN() return true',
        B: 'Used 1-based indexing for charAt(3) ("v") instead of 0-based ("i")',
        D: 'Combined string-NaN misconception with 1-based indexing and case confusion',
      },
    },
    {
      id: 'cs_q04',
      number: 4,
      subTopic: 'C++ Structures, OOP & Pointers',
      difficulty: 'Hard',
      role: 'Time Trap',
      expectedTimeSec: 120,
      question:
        'Read the C++ code:\nint a[] = {10, 15, 20, 25, 30};\nint *p = a;\nWhat is the output of:\n(a) cout << *(p + 2);\n(b) cout << *p + 3;',
      options: {
        A: '12 and 25',
        B: '20 and 13',
        C: '20 and 25',
        D: '15 and 13',
      },
      correctOption: 'B',
      explanation:
        'p points to a[0] = 10. *(p + 2) moves 2 elements ahead → a[2] = 20. *p + 3 adds 3 to value at p → 10 + 3 = 13.',
      distractorMap: {
        A: 'Swapped pointer arithmetic *(p+2) with value addition *p+3',
        C: 'Treated *p + 3 as *(p + 3) (dereferenced index 3 instead of adding 3 to 10)',
        D: 'Used 1-based offset for *(p + 2) (got 15 instead of 20)',
      },
    },
    {
      id: 'cs_q05',
      number: 5,
      subTopic: 'Data Structures (Stack)',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 30,
      question: 'Which data structure follows the LIFO (Last In, First Out) principle to organize data?',
      options: {
        A: 'Queue',
        B: 'Stack',
        C: 'Linked List',
        D: 'Array',
      },
      correctOption: 'B',
      explanation: 'A Stack inserts and removes elements from the same end (TOP), following LIFO.',
      distractorMap: {
        A: 'Confused LIFO (Stack) with FIFO (Queue)',
        C: 'Confused linear linked storage with LIFO access discipline',
        D: 'Confused random-access Array with LIFO Stack',
      },
    },
    {
      id: 'cs_q06',
      number: 6,
      subTopic: 'HTML & Web Hosting',
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 30,
      question: 'Which attribute is used with the <A> tag in HTML to specify the web page to be linked?',
      options: {
        A: 'src',
        B: 'link',
        C: 'href',
        D: 'url',
      },
      correctOption: 'C',
      explanation: 'The `href` (Hypertext Reference) attribute specifies the destination URL in an `<a href="...">` tag.',
      distractorMap: {
        A: 'Confused `<a href>` with `<img src>` / `<script src>`',
        B: 'Used non-existent `link` attribute on `<a>` tag',
        D: 'Guessed generic `url` attribute instead of `href`',
      },
    },
    {
      id: 'cs_q07',
      number: 7,
      subTopic: 'C++ Structures, OOP & Pointers',
      difficulty: 'Medium',
      role: 'Coverage Probe',
      expectedTimeSec: 55,
      question: 'What is Polymorphism in Object Oriented Programming, and what are its two types?',
      options: {
        A: 'Hiding internal data; Public and Private polymorphism',
        B: 'Ability of a message/function to take multiple forms; Compile-time and Run-time',
        C: 'Deriving a new class from an existing class; Single and Multiple',
        D: 'Binding data and functions into one unit; Static and Dynamic',
      },
      correctOption: 'B',
      explanation:
        'Polymorphism means "many forms" — implemented as Compile-time (function/operator overloading) and Run-time (virtual functions).',
      distractorMap: {
        A: 'Confused Polymorphism with Data Abstraction / Access Specifiers',
        C: 'Confused Polymorphism with Inheritance',
        D: 'Confused Polymorphism with Encapsulation',
      },
    },
    {
      id: 'cs_q08',
      number: 8,
      subTopic: 'Data Structures (Stack)',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 50,
      question: 'Which statement accurately describes Overflow and Underflow in stack operations?',
      options: {
        A: 'Overflow occurs on POP from an empty stack; Underflow occurs on PUSH to a full stack',
        B: 'Overflow occurs on PUSH to a full stack; Underflow occurs on POP from an empty stack',
        C: 'Both Overflow and Underflow occur only when deleting elements from a stack',
        D: 'Overflow means negative TOP value; Underflow means TOP equals MAX',
      },
      correctOption: 'B',
      explanation: 'Trying to PUSH when the stack is full causes Overflow; trying to POP when empty causes Underflow.',
      distractorMap: {
        A: 'Swapped Overflow and Underflow definitions',
        C: 'Assumed both errors occur only during deletion',
        D: 'Inverted TOP boundary conditions for empty vs full stack',
      },
    },
    {
      id: 'cs_q09',
      number: 9,
      subTopic: 'SQL & Databases',
      difficulty: 'Hard',
      role: 'Time Trap',
      expectedTimeSec: 120,
      question:
        'An `Employee` table has fields (Emp_name, Designation, Basic_pay, DA, Gross_pay). Which SQL query correctly updates the DA of all managers to 20% of their Basic_pay?',
      options: {
        A: "ALTER TABLE Employee SET DA = Basic_pay * 0.20 WHERE Designation = 'Manager';",
        B: "UPDATE Employee SET DA = Basic_pay * 0.20 WHERE Designation = 'Manager';",
        C: 'UPDATE Employee SET DA = Basic_pay * 0.20;',
        D: "UPDATE Employee SET DA = 20 WHERE Designation = 'Manager';",
      },
      correctOption: 'B',
      explanation: 'DML `UPDATE ... SET ... WHERE ...` modifies row values conditionally for Managers only.',
      distractorMap: {
        A: 'Confused DDL `ALTER TABLE` with DML `UPDATE` for changing row data',
        C: 'Forgot the `WHERE` clause (would overwrite DA for ALL employees!)',
        D: 'Set DA to literal 20 instead of 20% of Basic_pay (`Basic_pay * 0.20`)',
      },
    },
    {
      id: 'cs_q10',
      number: 10,
      subTopic: 'Data Structures (Stack)',
      difficulty: 'Hard',
      role: 'Core Chapter',
      expectedTimeSec: 90,
      question:
        'In a 0-indexed array stack `STACK[MAX]` initialized with `TOP = -1`, which sequence correctly performs the PUSH(VAL) operation?',
      options: {
        A: 'If TOP == MAX - 1 → Overflow; else STACK[TOP] = VAL; TOP = TOP + 1;',
        B: 'If TOP == MAX → Overflow; else TOP = TOP + 1; STACK[TOP] = VAL;',
        C: 'If TOP == MAX - 1 → Overflow; else TOP = TOP + 1; STACK[TOP] = VAL;',
        D: 'If TOP == -1 → Overflow; else TOP = TOP - 1; STACK[TOP] = VAL;',
      },
      correctOption: 'C',
      explanation:
        'For 0-indexed `STACK[0..MAX-1]`, full condition is `TOP == MAX - 1`; then increment `TOP` FIRST before writing `STACK[TOP] = VAL`.',
      distractorMap: {
        A: 'Inserted `STACK[TOP] = VAL` before incrementing `TOP` (overwrites existing top / crashes at -1)',
        B: 'Off-by-one full check (`TOP == MAX` instead of `TOP == MAX - 1`)',
        D: 'Confused PUSH with POP condition and decrement',
      },
    },
    {
      id: 'cs_q11',
      number: 11,
      subTopic: 'HTML & Web Hosting',
      difficulty: 'Medium',
      role: 'Coverage Probe',
      expectedTimeSec: 50,
      question: 'Which of the following is a major DEMERIT of Free Web Hosting compared to paid hosting?',
      options: {
        A: 'It cannot host static HTML pages',
        B: 'Limited storage/bandwidth, forced advertisements, and lack of full domain control',
        C: 'It requires purchasing dedicated physical server hardware',
        D: 'It always costs more per month than a Dedicated Server',
      },
      correctOption: 'B',
      explanation: 'Free hosting saves cost (merit), but restricts storage/bandwidth, injects ads, and limits custom domains.',
      distractorMap: {
        A: 'Incorrectly assumed HTML pages require paid hosting',
        C: 'Confused Free Hosting with Self-Hosting / Dedicated hardware',
        D: 'Contradicted the meaning of free hosting',
      },
    },
    {
      id: 'cs_q12',
      number: 12,
      subTopic: 'HTML & Web Hosting',
      difficulty: 'Hard',
      role: 'Core Chapter',
      expectedTimeSec: 90,
      question:
        'In the HTML table "Result of ABC school", the header "Year" spans 2 vertical rows, while "Students" spans 2 horizontal sub-columns ("Registered" and "Passed"). Which header tags are correct?',
      options: {
        A: '<th colspan="2">Year</th> and <th rowspan="2">Students</th>',
        B: '<th rowspan="2">Year</th> and <th colspan="2">Students</th>',
        C: '<th colspan="2">Year</th> and <th colspan="2">Students</th>',
        D: '<th rowspan="2">Year</th> and <th rowspan="2">Students</th>',
      },
      correctOption: 'B',
      explanation: '`rowspan="2"` merges 2 vertical rows for Year; `colspan="2"` merges 2 horizontal columns for Students.',
      distractorMap: {
        A: 'Swapped `rowspan` (vertical) and `colspan` (horizontal)',
        C: 'Used `colspan` for both vertical and horizontal merging',
        D: 'Used `rowspan` for both vertical and horizontal merging',
      },
    },
    {
      id: 'cs_q13',
      number: 13,
      subTopic: 'PHP',
      difficulty: 'Easy',
      role: 'Prerequisite Probe',
      expectedTimeSec: 30,
      question: 'The PHP operator used to join (concatenate) two strings is:',
      options: {
        A: '+',
        B: '.',
        C: '&',
        D: '::',
      },
      correctOption: 'B',
      explanation: 'In PHP, the dot (`.`) operator concatenates strings (e.g., `$a . $b`).',
      distractorMap: {
        A: 'Used JavaScript/C++ `+` operator instead of PHP `.` concatenation operator',
        C: 'Confused string concatenation with bitwise/reference `&`',
        D: 'Confused string concatenation with scope resolution `::`',
      },
    },
    {
      id: 'cs_q14',
      number: 14,
      subTopic: 'PHP',
      difficulty: 'Medium',
      role: 'Core Chapter',
      expectedTimeSec: 65,
      question:
        'Consider the PHP code:\n$A = 1;\nwhile($A <= 5) { echo "$A"; $A++; }\nWhat is its exact output and equivalent `for` loop header?',
      options: {
        A: 'Output: 1234   |   for($A=1; $A<5; $A++)',
        B: 'Output: 12345  |   for($A=1; $A<=5; $A++)',
        C: 'Output: 12345  |   for($A=1; $A<5; $A++)',
        D: 'Output: 1 2 3 4 5  |   for($A=0; $A<=5; $A++)',
      },
      correctOption: 'B',
      explanation: '`$A` runs from 1 through 5 inclusive with no spaces inside `echo "$A"`, printing `12345`.',
      distractorMap: {
        A: 'Off-by-one error: treated `<= 5` as `< 5`',
        C: 'Matched output `12345` but wrote `< 5` in the `for` loop header',
        D: 'Assumed `echo "$A"` adds spaces and started `$A` from 0',
      },
    },
    {
      id: 'cs_q15',
      number: 15,
      subTopic: 'PHP',
      difficulty: 'Easy-Medium',
      role: 'Core Chapter',
      expectedTimeSec: 50,
      question: 'Which PHP loop correctly displays all positive even numbers BELOW 100 (2, 4, 6 ... 98)?',
      options: {
        A: 'for($i = 2; $i <= 100; $i += 2) echo $i . " ";',
        B: 'for($i = 2; $i < 100; $i += 2) echo $i . " ";',
        C: 'for($i = 1; $i < 100; $i += 2) echo $i . " ";',
        D: 'for($i = 2; $i < 100; $i++) echo $i . " ";',
      },
      correctOption: 'B',
      explanation: 'Starts at 2, steps by 2 (`$i += 2`), and uses strict `$i < 100` so 100 is excluded.',
      distractorMap: {
        A: 'Used `<= 100` (includes 100 instead of strictly below 100)',
        C: 'Started at `$i = 1` (prints odd numbers instead of even numbers)',
        D: 'Used `$i++` (prints every integer instead of even numbers)',
      },
    },
    {
      id: 'cs_q16',
      number: 16,
      subTopic: 'SQL & Databases',
      difficulty: 'Easy-Medium',
      role: 'Core Chapter',
      expectedTimeSec: 45,
      question:
        'Which SQL query displays all records from the `Employee` table whose `Basic_pay` is MORE than 50,000?',
      options: {
        A: 'SELECT * FROM Employee WHERE Basic_pay >= 50000;',
        B: 'SELECT * FROM Employee WHERE Basic_pay > 50000;',
        C: 'SELECT * FROM Employee HAVING Basic_pay > 50000;',
        D: 'DISPLAY * FROM Employee WHERE Basic_pay > 50000;',
      },
      correctOption: 'B',
      explanation: '`SELECT * FROM Employee WHERE Basic_pay > 50000;` filters rows strictly greater than 50,000.',
      distractorMap: {
        A: 'Used `>=` (includes 50,000) instead of strictly `>` ("more than")',
        C: 'Used `HAVING` without `GROUP BY` instead of `WHERE`',
        D: 'Used non-SQL keyword `DISPLAY` instead of `SELECT`',
      },
    },
    {
      id: 'cs_q17',
      number: 17,
      subTopic: 'JavaScript',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 30,
      question: 'Which keyword is used in the Plus Two syllabus to declare a variable in JavaScript?',
      options: {
        A: 'int',
        B: 'var',
        C: 'dim',
        D: '$',
      },
      correctOption: 'B',
      explanation: 'JavaScript declares variables with `var` (as well as `let`/`const` in modern JS).',
      distractorMap: {
        A: 'Confused JavaScript variable declaration with C++ `int`',
        C: 'Confused JavaScript with VBScript `dim`',
        D: 'Confused JavaScript with PHP `$` variable prefix',
      },
    },
    {
      id: 'cs_q18',
      number: 18,
      subTopic: 'HTML & Web Hosting',
      difficulty: 'Easy',
      role: 'Core Chapter',
      expectedTimeSec: 30,
      question: 'The full form of VPS in web hosting is:',
      options: {
        A: 'Virtual Premium Service',
        B: 'Virtual Private Service',
        C: 'Virtual Premium Server',
        D: 'Virtual Private Server',
      },
      correctOption: 'D',
      explanation: 'VPS stands for Virtual Private Server.',
      distractorMap: {
        A: 'Confused Private Server with Premium Service',
        B: 'Confused Server with Service',
        C: 'Confused Private with Premium',
      },
    },
  ],
};
