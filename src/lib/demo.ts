// Demo accounts for the jury. These passwords are intentionally public:
// they only unlock fictional demo users seeded by scripts/create-demo-users.ts.
export const DEMO_PASSWORD = 'CropChainDemo#2026'

export type Role = 'farmer' | 'exporter' | 'buyer' | 'admin'

export interface DemoAccount {
  key: string
  email: string
  role: Role
  display_name: string
  org_name: string
  /** shown on the "Try as" buttons */
  tryAs?: boolean
  profile: Record<string, unknown>
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  // 15 farmer producer organisations
  { key: 'farmer', email: 'demo-farmer@example.com', role: 'farmer', tryAs: true,
    display_name: 'Harjeet Kaur Sandhu', org_name: 'Sutlej Kisan FPO',
    profile: { district: 'Ludhiana', village: 'Dakha', phone: '+91 98140 10001', members: 412 } },
  { key: 'fpo-02', email: 'demo-fpo-02@example.com', role: 'farmer',
    display_name: 'Baldev Singh Grewal', org_name: 'Khanna Grain Growers FPO',
    profile: { district: 'Khanna', village: 'Rauni', phone: '+91 98140 10002', members: 286 } },
  { key: 'fpo-03', email: 'demo-fpo-03@example.com', role: 'farmer',
    display_name: 'Manpreet Singh Aulakh', org_name: 'Majha Wheat Producers FPO',
    profile: { district: 'Amritsar', village: 'Jandiala', phone: '+91 98140 10003', members: 355 } },
  { key: 'fpo-04', email: 'demo-fpo-04@example.com', role: 'farmer',
    display_name: 'Kulwinder Kaur Brar', org_name: 'Moga Golden Harvest FPO',
    profile: { district: 'Moga', village: 'Ajitwal', phone: '+91 98140 10004', members: 198 } },
  { key: 'fpo-05', email: 'demo-fpo-05@example.com', role: 'farmer',
    display_name: 'Gurnam Singh Cheema', org_name: 'Ghaggar Valley Farmers FPO',
    profile: { district: 'Patiala', village: 'Samana', phone: '+91 98140 10005', members: 240 } },
  { key: 'fpo-06', email: 'demo-fpo-06@example.com', role: 'farmer',
    display_name: 'Jaswinder Singh Dhillon', org_name: 'Malwa Kisan Sangrur FPO',
    profile: { district: 'Sangrur', village: 'Dhuri', phone: '+91 98140 10006', members: 307 } },
  { key: 'fpo-07', email: 'demo-fpo-07@example.com', role: 'farmer',
    display_name: 'Paramjit Kaur Sidhu', org_name: 'Bathinda Canal Growers FPO',
    profile: { district: 'Bathinda', village: 'Rampura Phul', phone: '+91 98140 10007', members: 264 } },
  { key: 'fpo-08', email: 'demo-fpo-08@example.com', role: 'farmer',
    display_name: 'Rajinder Singh Bains', org_name: 'Doaba Fields FPO',
    profile: { district: 'Jalandhar', village: 'Nakodar', phone: '+91 98140 10008', members: 221 } },
  { key: 'fpo-09', email: 'demo-fpo-09@example.com', role: 'farmer',
    display_name: 'Sukhdev Singh Gill', org_name: 'Ferozepur Border Farmers FPO',
    profile: { district: 'Ferozepur', village: 'Zira', phone: '+91 98140 10009', members: 318 } },
  { key: 'fpo-10', email: 'demo-fpo-10@example.com', role: 'farmer',
    display_name: 'Amandeep Kaur Virk', org_name: 'Fatehgarh Sahib Agro FPO',
    profile: { district: 'Fatehgarh Sahib', village: 'Sirhind', phone: '+91 98140 10010', members: 176 } },
  { key: 'fpo-11', email: 'demo-fpo-11@example.com', role: 'farmer',
    display_name: 'Gurpreet Singh Dhaliwal', org_name: 'Barnala Kisan Collective FPO',
    profile: { district: 'Barnala', village: 'Tapa', phone: '+91 98140 10011', members: 233 } },
  { key: 'fpo-12', email: 'demo-fpo-12@example.com', role: 'farmer',
    display_name: 'Navjot Singh Randhawa', org_name: 'Kapurthala Beas Growers FPO',
    profile: { district: 'Kapurthala', village: 'Sultanpur Lodhi', phone: '+91 98140 10012', members: 189 } },
  { key: 'fpo-13', email: 'demo-fpo-13@example.com', role: 'farmer',
    display_name: 'Harpreet Kaur Mann', org_name: 'Mansa Wheat & Mustard FPO',
    profile: { district: 'Mansa', village: 'Budhlada', phone: '+91 98140 10013', members: 247 } },
  { key: 'fpo-14', email: 'demo-fpo-14@example.com', role: 'farmer',
    display_name: 'Balwinder Singh Saini', org_name: 'Hoshiarpur Kandi Farmers FPO',
    profile: { district: 'Hoshiarpur', village: 'Garhshankar', phone: '+91 98140 10014', members: 158 } },
  { key: 'fpo-15', email: 'demo-fpo-15@example.com', role: 'farmer',
    display_name: 'Simranjit Singh Brar', org_name: 'Faridkot Green Fields FPO',
    profile: { district: 'Faridkot', village: 'Jaitu', phone: '+91 98140 10015', members: 272 } },

  // 2 wholesalers / exporters (buy lots from farmers)
  { key: 'exporter', email: 'demo-exporter@example.com', role: 'exporter', tryAs: true,
    display_name: 'Rohan Mehta', org_name: 'Five Rivers Agri Exports',
    profile: { city: 'Ludhiana', iec_no: 'AAFCF2026K', markets: ['UAE', 'Bangladesh', 'Indonesia'] } },
  { key: 'exp-amritsar', email: 'demo-exp-amritsar@example.com', role: 'exporter',
    display_name: 'Simran Bedi', org_name: 'Amritsar Grain Lines Pvt Ltd',
    profile: { city: 'Amritsar', iec_no: 'AAKCA7741M', markets: ['UAE', 'Oman'] } },

  // 1 foreign importer (buys export consignments)
  { key: 'buyer', email: 'demo-buyer@example.com', role: 'buyer', tryAs: true,
    display_name: 'Omar Al Hashimi', org_name: 'Gulf Crescent Milling LLC',
    profile: { country: 'UAE', port: 'Jebel Ali', annual_volume_t: 60000, grade_pref: 'A' } },

  { key: 'admin', email: 'demo-admin@example.com', role: 'admin', tryAs: true,
    display_name: 'Crop Chain QA Ops', org_name: 'Crop Chain Ops & QA',
    profile: {} },
]

export const TRY_AS = DEMO_ACCOUNTS.filter((a) => a.tryAs)
export const isDemoEmail = (email?: string | null) => !!email && DEMO_ACCOUNTS.some((a) => a.email === email)
