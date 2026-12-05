/** Montants : entiers en FCFA. Dates de jour : « AAAA-MM-JJ ». Horodatages : ISO UTC. */

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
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
