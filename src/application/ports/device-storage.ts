/** Place utilisée par le site et plafond accordé par le navigateur, en octets. */
export interface StorageEstimate {
  usage: number;
  quota: number;
}

/** Port : stockage de l'appareil (persistance et place disponible). */
export interface DeviceStorage {
  /** Demande au navigateur de ne pas effacer les données ; vrai s'il accepte. */
  persist(): Promise<boolean>;
  isPersisted(): Promise<boolean>;
  /** Null quand le navigateur ne donne pas l'information. */
  estimate(): Promise<StorageEstimate | null>;
}
