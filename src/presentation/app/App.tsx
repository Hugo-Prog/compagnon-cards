import { SetsPage } from '../sets/SetsPage';
import type { SetsStore } from '../sets/sets-store';
import { SetsStoreProvider } from '../sets/sets-store-context';
import { Layout } from './Layout';
import './styles.css';

export interface AppProps {
  setsStore: SetsStore;
}

/** Racine de l'interface. Les stores sont fournis par la racine de composition. */
export function App({ setsStore }: AppProps) {
  return (
    <SetsStoreProvider store={setsStore}>
      <Layout>
        <SetsPage />
      </Layout>
    </SetsStoreProvider>
  );
}
