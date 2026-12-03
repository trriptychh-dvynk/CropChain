import type { Grade } from './grading'
import type { Role } from './demo'

export type { Role, Grade }

export interface Profile {
  id: string
  role: Role
  display_name: string | null
  org_name: string | null
  phone: string | null
  district: string | null
  village: string | null
  members: number | null
  iec_no: string | null
  city: string | null
  markets: string[] | null
  country: string | null
  port: string | null
  annual_volume_t: number | null
  grade_pref: string | null
  onboarding_done: boolean
  is_demo: boolean
}

export type LotStatus = 'registered' | 'testing' | 'graded' | 'listed' | 'sold' | 'in_consignment'
export type ConsignmentStatus =
  | 'draft' | 'listed' | 'sold' | 'escrow_held' | 'shipped' | 'delivered' | 'released' | 'disputed' | 'refunded'

export interface LabResult {
  lot_id?: string
  moisture: number
  protein: number
  test_weight: number
  foreign_matter: number
  damaged: number
  residue_pass: boolean
  lab_name: string
  is_simulated: boolean
  tested_at: string
}

export interface Lot {
  id: string
  code: string
  farmer_id: string | null
  owner_id: string | null
  fpo_name: string | null
  district: string | null
  village: string | null
  variety: string | null
  harvest_date: string | null
  quantity_t: number
  bags: number
  status: LotStatus
  grade: Grade | null
  ask_price_per_t: number | null
  flagged: boolean
  created_at: string
  lab_results?: LabResult | null
}

export interface Consignment {
  id: string
  code: string
  exporter_id: string | null
  destination_port: string
  destination_country: string | null
  ask_price_per_t: number | null
  grade: 'A' | 'B' | null
  status: ConsignmentStatus
  buyer_id: string | null
  dispute_reason: string | null
  created_at: string
  consignment_lots?: { lot_id: string; lots?: Lot }[]
}

export interface Order {
  id: string
  stage: 1 | 2
  lot_id: string | null
  consignment_id: string | null
  seller_id: string | null
  buyer_id: string | null
  qty_t: number
  price_per_t: number
  total: number
  platform_fee: number
  cert_fee: number
  escrow_status: 'settled' | 'held' | 'released' | 'disputed' | 'refunded'
  fulfilment: 'placed' | 'dispatched' | 'received' | null
  vehicle_no: string | null
  dispatched_at: string | null
  received_at: string | null
  created_at: string
}

export interface LedgerRow {
  seq: number
  event: string
  payload_text: string
  prev_hash: string
  hash: string
  created_at: string
  entity_code?: string
  entity_type?: string
}

export interface VerifyLot {
  lot: {
    id: string; ask_price_per_t: number | null; code: string; fpo_name: string; district: string; village: string; variety: string
    harvest_date: string; quantity_t: number; bags: number; status: LotStatus; grade: Grade | null
    flagged: boolean; owner: string; farmer: string
  }
  lab: LabResult | null
  consignment: { code: string; destination_port: string; destination_country: string; status: ConsignmentStatus; exporter: string; buyer: string | null } | null
  ledger: LedgerRow[]
}

export interface VerifyConsignment {
  consignment: {
    id: string; code: string; destination_port: string; destination_country: string | null; grade: 'A' | 'B' | null
    status: ConsignmentStatus; ask_price_per_t: number | null; dispute_reason: string | null
    exporter: string; exporter_iec: string | null; buyer: string | null; created_at: string
  }
  lots: VerifyLot[]
  ledger: LedgerRow[]
}
