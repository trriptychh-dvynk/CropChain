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
  { key: 'farmer', email: 'demo-farmer@example.com', role: 'farmer', tryAs: true,
    display_name: 'Harjeet Kaur Sandhu', org_name: 'Sutlej Kisan FPO',
    profile: { district: 'Ludhiana', village: 'Dakha', phone: '+91 98140 00001', members: 412 } },
  { key: 'fpo-khanna', email: 'demo-fpo-khanna@example.com', role: 'farmer',
    display_name: 'Baldev Singh Grewal', org_name: 'Khanna Grain Growers FPO',
    profile: { district: 'Khanna', village: 'Rauni', phone: '+91 98140 00002', members: 286 } },
  { key: 'fpo-amritsar', email: 'demo-fpo-amritsar@example.com', role: 'farmer',
    display_name: 'Manpreet Singh Aulakh', org_name: 'Majha Wheat Producers FPO',
    profile: { district: 'Amritsar', village: 'Jandiala', phone: '+91 98140 00003', members: 355 } },
  { key: 'fpo-moga', email: 'demo-fpo-moga@example.com', role: 'farmer',
    display_name: 'Kulwinder Kaur Brar', org_name: 'Moga Golden Harvest FPO',
    profile: { district: 'Moga', village: 'Ajitwal', phone: '+91 98140 00004', members: 198 } },
  { key: 'fpo-patiala', email: 'demo-fpo-patiala@example.com', role: 'farmer',
    display_name: 'Gurnam Singh Cheema', org_name: 'Ghaggar Valley Farmers FPO',
    profile: { district: 'Patiala', village: 'Samana', phone: '+91 98140 00005', members: 240 } },
  { key: 'fpo-sangrur', email: 'demo-fpo-sangrur@example.com', role: 'farmer',
    display_name: 'Jaswinder Singh Dhillon', org_name: 'Malwa Kisan Sangrur FPO',
    profile: { district: 'Sangrur', village: 'Dhuri', phone: '+91 98140 00006', members: 307 } },

  { key: 'exporter', email: 'demo-exporter@example.com', role: 'exporter', tryAs: true,
    display_name: 'Rohan Mehta', org_name: 'Five Rivers Agri Exports',
    profile: { city: 'Ludhiana', iec_no: 'AAFCF2026K', markets: ['UAE', 'Bangladesh', 'Indonesia'] } },
  { key: 'exp-amritsar', email: 'demo-exp-amritsar@example.com', role: 'exporter',
    display_name: 'Simran Bedi', org_name: 'Amritsar Grain Lines Pvt Ltd',
    profile: { city: 'Amritsar', iec_no: 'AAKCA7741M', markets: ['UAE', 'Indonesia'] } },
  { key: 'exp-doaba', email: 'demo-exp-doaba@example.com', role: 'exporter',
    display_name: 'Arjun Khurana', org_name: 'Doaba Overseas Trading',
    profile: { city: 'Ludhiana', iec_no: 'AAGFD5512Q', markets: ['Bangladesh'] } },

  { key: 'buyer', email: 'demo-buyer@example.com', role: 'buyer', tryAs: true,
    display_name: 'Omar Al Hashimi', org_name: 'Gulf Crescent Milling LLC',
    profile: { country: 'UAE', port: 'Jebel Ali', annual_volume_t: 60000, grade_pref: 'A' } },
  { key: 'buyer-ctg', email: 'demo-buyer-ctg@example.com', role: 'buyer',
    display_name: 'Tanvir Rahman', org_name: 'Bay Delta Flour Mills Ltd',
    profile: { country: 'Bangladesh', port: 'Chittagong', annual_volume_t: 90000, grade_pref: 'B' } },
  { key: 'buyer-jkt', email: 'demo-buyer-jkt@example.com', role: 'buyer',
    display_name: 'Dewi Santoso', org_name: 'Java Sunrise Flour Mills',
    profile: { country: 'Indonesia', port: 'Jakarta (Tanjung Priok)', annual_volume_t: 45000, grade_pref: 'A' } },

  { key: 'admin', email: 'demo-admin@example.com', role: 'admin', tryAs: true,
    display_name: 'Crop Chain QA Ops', org_name: 'Crop Chain Ops & QA',
    profile: {} },
]

export const TRY_AS = DEMO_ACCOUNTS.filter((a) => a.tryAs)
export const isDemoEmail = (email?: string | null) => !!email && DEMO_ACCOUNTS.some((a) => a.email === email)
