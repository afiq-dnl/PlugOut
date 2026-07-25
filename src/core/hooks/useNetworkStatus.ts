import { useState, useEffect } from 'react';
import NetInfo from '@react-native-community/netinfo';

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState<boolean | null>(null);

  useEffect(() => {
    NetInfo.fetch().then(state => setIsConnected(state.isConnected));
    return NetInfo.addEventListener(state => setIsConnected(state.isConnected));
  }, []);

  return { isConnected };
}
