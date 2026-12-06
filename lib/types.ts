/** Montants : entiers en FCFA. Dates de jour : « AAAA-MM-JJ ». Horodatages : ISO UTC. */

/** Informations facultatives du collecteur (page Profil, reçus). */
export interface ProfileDetails {
  business_name?: string | null;
  whatsapp?: string | null;
  momo_number?: string | null;
  city?: string | null;
  area?: string | null;
  address?: string | null;
  collection_hours?: string | null;
  receipt_note?: string | null;
}

export const PROFILE_DETAIL_KEYS = [
  'business_name',
  'whatsapp',
  'momo_number',
  'city',
  'area',
  'address',
  'collection_hours',
  'receipt_note',
] as const satisfies readonly (keyof ProfileDetails)[];

export interface Profile extends ProfileDetails {
  id: string;
  full_name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

/** Lien secret du reçu QR d'un client (voir la migration receipts). */
export interface ReceiptLink {
  id: string;
  collector_id: string;
  client_id: string;
  /** 32 caractères base64url tirés au hasard (≈ 192 bits) */
  token: string;
  created_at: string;
  updated_at: string;
  revoked_at: string | null;
  deleted_at: string | null;
}

export interface Client {
  id: string;
  collector_id: string;
  full_name: string;
  phone: string | null;
  /** Mise journalière fixe */
  daily_amount: number;
  /** Durée du cycle en jours (31 par défaut) */
  cycle_days: number;
  /** Premier jour du cycle en cours */
  cycle_start: string;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Payment {
  id: string;
  collector_id: string;
  client_id: string;
  amount: number;
  paid_on: string;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Remise de fin de cycle : le client récupère son épargne, le collecteur garde sa commission. */
export interface Payout {
  id: string;
  collector_id: string;
  client_id: string;
  amount: number;
  commission: number;
  paid_on: string;
  cycle_start: string;
  note: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}
