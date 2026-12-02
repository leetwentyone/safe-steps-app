import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
} from 'react';

import {
    getOrganiserProfile,
    organiserLogin,
    organiserLogout,
    type OrganiserProfile,
} from '@/services/organiser-auth';

import {
    deleteOrganiserAuthToken,
    getOrganiserAuthToken,
} from '@/services/secure-storage';

type OrganiserAuthContextType = {
  organiser: OrganiserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const OrganiserAuthContext =
  createContext<OrganiserAuthContextType | undefined>(undefined);

export function OrganiserAuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [organiser, setOrganiser] =
    useState<OrganiserProfile | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      try {
        const token = await getOrganiserAuthToken();

        if (token) {
          const profile = await getOrganiserProfile();
          setOrganiser(profile);
        }
      } catch {
        await deleteOrganiserAuthToken();
        setOrganiser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function signIn(
    email: string,
    password: string
  ): Promise<void> {
    const profile = await organiserLogin(email, password);
    setOrganiser(profile);
  }

  async function signOut(): Promise<void> {
    try {
      await organiserLogout();
    } finally {
      setOrganiser(null);
    }
  }

  return (
    <OrganiserAuthContext.Provider
      value={{
        organiser,
        loading,
        signIn,
        signOut,
      }}
    >
      {children}
    </OrganiserAuthContext.Provider>
  );
}

export function useOrganiserAuth() {
  const context = useContext(OrganiserAuthContext);

  if (!context) {
    throw new Error(
      'useOrganiserAuth must be used within OrganiserAuthProvider.'
    );
  }

  return context;
}