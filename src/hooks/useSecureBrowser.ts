import { useEffect, useState } from 'react';

export interface SecureBrowserState {
  examActive: boolean;
  violationCount: number;
  candidateId: string | null;
  wsConnected: boolean;
}

export function useSecureBrowser(candidateId?: string) {
  const [state, setState] = useState<SecureBrowserState>({
    examActive: false,
    violationCount: 0,
    candidateId: null,
    wsConnected: false,
  });

  const isSupported = typeof window !== 'undefined' && (window as any).secureBrowser?.isSecureBrowser;

  useEffect(() => {
    if (!isSupported) return;

    const sb = (window as any).secureBrowser;

    if (candidateId) {
      sb.setCandidateId(candidateId);
      sb.notifyExamStarted();
    }

    const updateState = async () => {
      const s = await sb.getExamState();
      setState(s);
    };

    updateState();

    const unsubViolation = sb.onViolation((payload: any) => {
      console.warn('[SecureBrowser] Violation:', payload);
      updateState();
    });

    const unsubWs = sb.onWsStatus((status: any) => {
      console.log('[SecureBrowser] WS Status:', status);
      updateState();
    });

    const unsubLockdown = sb.onLockdownActive((active: boolean) => {
      console.log('[SecureBrowser] Lockdown Active:', active);
      updateState();
    });

    return () => {
      unsubViolation();
      unsubWs();
      unsubLockdown();
    };
  }, [isSupported, candidateId]);

  return {
    isSupported,
    state,
    sendViolation: (event: string, severity: string, extra?: any) => {
      if (isSupported) (window as any).secureBrowser.sendViolation(event, severity, extra);
    },
    confirmClose: () => {
      if (isSupported) (window as any).secureBrowser.confirmClose();
    }
  };
}
