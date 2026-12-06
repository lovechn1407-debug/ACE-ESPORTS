import { useCallback, useEffect, useRef, useState } from 'react';
import { invalidateBackStep, popBackStep, pushBackStep } from '../utils/navigationHistory';

/**
 * Manages a boolean modal/overlay whose open/close state is synchronized
 * with the browser's History stack (System Back closes the modal).
 */
export function useBackModal(initialOpen = false, onBackClose?: () => void) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const mountedRef = useRef(true);
  const openRef = useRef(initialOpen);
  const stepIdRef = useRef<number | null>(null);
  const onBackCloseRef = useRef(onBackClose);

  openRef.current = isOpen;
  onBackCloseRef.current = onBackClose;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const open = useCallback(() => {
    if (openRef.current) return;
    stepIdRef.current = pushBackStep(
      () => {
        setIsOpen(false);
        stepIdRef.current = null;
        onBackCloseRef.current?.();
      },
      () => mountedRef.current && openRef.current
    );
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    popBackStep(stepIdRef.current, () => {
      setIsOpen(false);
      stepIdRef.current = null;
      onBackCloseRef.current?.();
    });
  }, []);

  const closeSilently = useCallback(() => {
    invalidateBackStep(stepIdRef.current);
    stepIdRef.current = null;
    setIsOpen(false);
  }, []);

  return { isOpen, open, close, closeSilently, setIsOpen };
}

/**
 * Manages multi-step sub-views within a screen (e.g. Wallet recharge steps,
 * LAN event details/lobby, Admin sidebar tabs) backed by browser history.
 */
export function useBackSubView<T>(initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  const mountedRef = useRef(true);
  const valueRef = useRef<T>(initialValue);
  const stepStackRef = useRef<{ expected: T; stepId: number }[]>([]);

  valueRef.current = value;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const pushView = useCallback((next: T, onBackSideEffect?: () => void) => {
    const prev = valueRef.current;
    if (Object.is(prev, next)) return;

    const id = pushBackStep(
      () => {
        stepStackRef.current.pop();
        onBackSideEffect?.();
        setValue(prev);
      },
      () => mountedRef.current && Object.is(valueRef.current, next)
    );
    stepStackRef.current.push({ expected: next, stepId: id });
    setValue(next);
  }, []);

  const popView = useCallback((fallback: T, onBackSideEffect?: () => void) => {
    const top = stepStackRef.current[stepStackRef.current.length - 1];
    popBackStep(top?.stepId ?? null, () => {
      stepStackRef.current.pop();
      onBackSideEffect?.();
      setValue(fallback);
    });
  }, []);

  const resetView = useCallback((next: T) => {
    while (stepStackRef.current.length > 0) {
      const entry = stepStackRef.current.pop();
      invalidateBackStep(entry?.stepId);
    }
    setValue(next);
  }, []);

  return { value, pushView, popView, resetView, setValue };
}
