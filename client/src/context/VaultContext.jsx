import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';

const VaultContext = createContext();

function getRemainingSecondsFromToken(token) {
  if (!token) return 0;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return 0;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload.exp) return 600;
    const diff = Math.floor(payload.exp - Date.now() / 1000);
    return diff > 0 ? diff : 0;
  } catch {
    return 0;
  }
}

export const VaultProvider = ({ children }) => {
  const initialToken = (() => {
    const stored = sessionStorage.getItem('sdl_vault_token');
    if (stored && getRemainingSecondsFromToken(stored) > 0) {
      return stored;
    }
    sessionStorage.removeItem('sdl_vault_token');
    return null;
  })();

  const [vaultToken, setVaultToken] = useState(initialToken);
  const [isUnlocked, setIsUnlocked] = useState(!!initialToken);
  const [remainingSeconds, setRemainingSeconds] = useState(() => getRemainingSecondsFromToken(initialToken));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const onSuccessCallbackRef = useRef(null);

  const lockVault = useCallback(() => {
    setVaultToken(null);
    sessionStorage.removeItem('sdl_vault_token');
    setIsUnlocked(false);
    setRemainingSeconds(0);
  }, []);

  // Auto-lock countdown timer
  useEffect(() => {
    let interval = null;
    if (isUnlocked && remainingSeconds > 0) {
      interval = setInterval(() => {
        setRemainingSeconds(prev => {
          if (prev <= 1) {
            lockVault();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isUnlocked, remainingSeconds, lockVault]);

  const unlockVault = (token, minutes = 10) => {
    sessionStorage.setItem('sdl_vault_token', token);
    setVaultToken(token);
    setIsUnlocked(true);
    const expSeconds = getRemainingSecondsFromToken(token);
    setRemainingSeconds(expSeconds > 0 ? expSeconds : minutes * 60);
    setIsModalOpen(false);

    const cb = onSuccessCallbackRef.current;
    onSuccessCallbackRef.current = null;
    if (cb) {
      cb();
    }
  };

  const requestUnlock = (callback = null) => {
    const hasValidSessionToken = getRemainingSecondsFromToken(sessionStorage.getItem('sdl_vault_token')) > 0;
    if (isUnlocked || hasValidSessionToken) {
      if (!isUnlocked && hasValidSessionToken) {
        const stored = sessionStorage.getItem('sdl_vault_token');
        setVaultToken(stored);
        setIsUnlocked(true);
        setRemainingSeconds(getRemainingSecondsFromToken(stored));
      }
      if (callback) callback();
      return;
    }
    onSuccessCallbackRef.current = callback || null;
    setIsModalOpen(true);
  };

  const formatRemainingTime = () => {
    const mins = Math.floor(remainingSeconds / 60);
    const secs = remainingSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <VaultContext.Provider
      value={{
        isUnlocked,
        vaultToken,
        remainingSeconds,
        formattedTime: formatRemainingTime(),
        unlockVault,
        lockVault,
        requestUnlock,
        isModalOpen,
        setIsModalOpen
      }}
    >
      {children}
    </VaultContext.Provider>
  );
};

export const useVault = () => useContext(VaultContext);
