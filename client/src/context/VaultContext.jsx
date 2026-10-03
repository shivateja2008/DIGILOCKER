import React, { createContext, useContext, useState, useEffect } from 'react';

const VaultContext = createContext();

export const VaultProvider = ({ children }) => {
  const [vaultToken, setVaultToken] = useState(() => sessionStorage.getItem('sdl_vault_token') || null);
  const [isUnlocked, setIsUnlocked] = useState(!!sessionStorage.getItem('sdl_vault_token'));
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [onSuccessCallback, setOnSuccessCallback] = useState(null);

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
  }, [isUnlocked, remainingSeconds]);

  const unlockVault = (token, minutes = 10) => {
    setVaultToken(token);
    sessionStorage.setItem('sdl_vault_token', token);
    setIsUnlocked(true);
    setRemainingSeconds(minutes * 60);

    if (onSuccessCallback) {
      onSuccessCallback();
      setOnSuccessCallback(null);
    }
    setIsModalOpen(false);
  };

  const lockVault = () => {
    setVaultToken(null);
    sessionStorage.removeItem('sdl_vault_token');
    setIsUnlocked(false);
    setRemainingSeconds(0);
  };

  const requestUnlock = (callback = null) => {
    if (isUnlocked) {
      if (callback) callback();
      return;
    }
    if (callback) setOnSuccessCallback(() => callback);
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
