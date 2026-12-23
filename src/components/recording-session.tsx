import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  canUseDisk,
  durationFromCount,
  openPath,
  readActive,
  readCommandResult,
  readPendingRecording,
  requestCommand,
  setRecording as writeRecording,
} from "@/record-store";

interface RecordingSessionState {
  duration: string;
  recording: boolean;
  size: string;
}

interface RecordingSessionActions {
  clearRecord: () => void;
  exportRecord: () => void;
  setRecording: (recording: boolean) => void;
}

interface RecordingSessionContextValue {
  state: RecordingSessionState;
  actions: RecordingSessionActions;
}

const RecordingSessionContext =
  createContext<RecordingSessionContextValue | null>(null);

const formatClock = function formatClock(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
};

const useRecordingSession = function useRecordingSession() {
  const value = use(RecordingSessionContext);
  if (!value) {
    throw new Error(
      "RecordingSession components must be used within RecordingSession.Provider"
    );
  }
  return value;
};

const RecordingSessionProvider = function RecordingSessionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [recording, setRecording] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [sizeBytes, setSizeBytes] = useState(0);
  const intendedRecording = useRef<boolean | null>(null);
  const lastActiveId = useRef<string | null>(null);

  const applyActive = useCallback(
    (
      active: { count: number; recording: boolean; sizeBytes: number },
      pendingRecording: boolean | null
    ) => {
      setRecording(pendingRecording ?? active.recording);
      setDurationMs(durationFromCount(active.count));
      setSizeBytes(active.sizeBytes);
    },
    []
  );

  useEffect(() => {
    if (!canUseDisk()) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      const active = await readActive();
      const pending = await readPendingRecording();
      const pendingMatches =
        pending &&
        typeof pending.recording === "boolean" &&
        (pending.id === null || pending.id === active.id);
      if (lastActiveId.current !== active.id && !pendingMatches) {
        intendedRecording.current = null;
      }
      lastActiveId.current = active.id;
      if (
        intendedRecording.current !== null &&
        active.id &&
        active.recording === intendedRecording.current &&
        !pendingMatches
      ) {
        intendedRecording.current = null;
      }
      if (!cancelled) {
        applyActive(
          active,
          pendingMatches ? pending.recording : intendedRecording.current
        );
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 400);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [applyActive]);

  const updateRecording = useCallback((next: boolean) => {
    intendedRecording.current = next;
    setRecording(next);
    if (!canUseDisk()) {
      return;
    }
    void writeRecording(next);
  }, []);

  const clearRecord = useCallback(() => {
    setDurationMs(0);
    setSizeBytes(0);
    if (!canUseDisk()) {
      return;
    }
    void requestCommand("delete");
  }, []);

  const exportRecord = useCallback(() => {
    if (!canUseDisk()) {
      return;
    }
    const exportAndOpen = async () => {
      const nonce = await requestCommand("export");
      if (nonce === null) {
        return;
      }
      const started = Date.now();
      const check = async () => {
        const result = await readCommandResult();
        if (!result || result.nonce !== nonce) {
          if (Date.now() - started < 60_000) {
            window.setTimeout(() => {
              void check();
            }, 400);
          }
          return;
        }
        if (result.ok && result.exportPath) {
          await openPath(result.exportPath);
        }
      };
      window.setTimeout(() => {
        void check();
      }, 400);
    };
    void exportAndOpen();
  }, []);

  const value = useMemo(
    () => ({
      state: {
        duration: formatClock(durationMs),
        recording,
        size: formatSize(sizeBytes),
      },
      actions: {
        clearRecord,
        exportRecord,
        setRecording: updateRecording,
      },
    }),
    [
      clearRecord,
      durationMs,
      exportRecord,
      recording,
      sizeBytes,
      updateRecording,
    ]
  );

  return (
    <RecordingSessionContext value={value}>{children}</RecordingSessionContext>
  );
};

const formatSize = function formatSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const RecordingSwitch = function RecordingSwitch() {
  const {
    state: { recording },
    actions: { setRecording },
  } = useRecordingSession();

  return (
    <Field orientation="horizontal">
      <FieldLabel htmlFor="timelapse-recording" className="flex-auto">
        Time-lapse Recording
      </FieldLabel>
      <Switch
        id="timelapse-recording"
        checked={recording}
        onCheckedChange={(nextChecked) => {
          if (typeof nextChecked === "boolean") {
            setRecording(nextChecked);
          }
        }}
      />
    </Field>
  );
};

const RecordingTimes = function RecordingTimes() {
  const {
    state: { duration },
  } = useRecordingSession();

  return (
    <Field orientation="horizontal">
      <FieldTitle className="flex-auto">Time-lapse Duration:</FieldTitle>
      <span className="text-muted-foreground text-xs leading-4 tabular-nums">
        {duration}
      </span>
    </Field>
  );
};

const RecordingSize = function RecordingSize() {
  const {
    state: { size },
  } = useRecordingSession();

  return (
    <Field orientation="horizontal">
      <FieldTitle className="flex-auto">Time-lapse Size:</FieldTitle>
      <span className="text-muted-foreground text-xs leading-4 tabular-nums">
        {size}
      </span>
    </Field>
  );
};

const RecordingClearIdle = function RecordingClearIdle({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="lg"
      variant="secondary"
      className="mt-4 w-full"
      onClick={onClick}
    >
      Delete record
    </Button>
  );
};

const RecordingClearConfirm = function RecordingClearConfirm({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="clear-confirm mt-4 flex w-full">
      <Button
        type="button"
        size="lg"
        variant="destructive"
        className="min-w-0 flex-1"
        onClick={onConfirm}
      >
        Confirm
      </Button>
      <Button
        type="button"
        size="lg"
        variant="secondary"
        className="min-w-0 flex-1"
        onClick={onCancel}
      >
        Cancel
      </Button>
    </div>
  );
};

const RecordingClear = function RecordingClear() {
  const {
    actions: { clearRecord },
  } = useRecordingSession();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <RecordingClearConfirm
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          clearRecord();
          setConfirming(false);
        }}
      />
    );
  }

  return <RecordingClearIdle onClick={() => setConfirming(true)} />;
};

const RecordingExport = function RecordingExport() {
  const {
    actions: { exportRecord },
  } = useRecordingSession();

  return (
    <Button
      type="button"
      size="lg"
      className="mt-2 w-full"
      onClick={exportRecord}
    >
      Export video
    </Button>
  );
};

const RecordingFields = function RecordingFields({
  children,
}: {
  children: ReactNode;
}) {
  return <FieldGroup>{children}</FieldGroup>;
};

export const RecordingSession = {
  Provider: RecordingSessionProvider,
  Fields: RecordingFields,
  Switch: RecordingSwitch,
  Times: RecordingTimes,
  Size: RecordingSize,
  Clear: RecordingClear,
  Export: RecordingExport,
};
