export interface Contact {
  created_at: string;
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  unsubscribed: boolean;
}

export type SelectingField =
  | {
      /**
       * The contact id.
       */
      id: string;
      /**
       * The contact email.
       */
      email?: undefined | null;
    }
  | {
      /**
       * The contact id.
       */
      id?: undefined | null;
      /**
       * The contact email.
       */
      email: string;
    };
