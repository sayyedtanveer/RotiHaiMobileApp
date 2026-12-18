export type AuthSession = {
  accessToken: string;
  partnerId?: string;
  chefId?: string;
  username?: string;
  expiresAt?: number;
  isAuthenticated: boolean;
};

export type LoginRequest = {
  username: string;
  password: string;
};

export type LoginResponse = {
  accessToken: string;
  partner?: {
    id?: string;
    username?: string;
    chefId?: string;
    chefName?: string;
  };
  /** Legacy response shape retained for compatible environments. */
  user?: {
    partnerId?: string;
    chefId?: string;
    username?: string;
  };
};

export type ApiErrorShape = {
  message: string;
  status?: number;
  code?: string;
};
