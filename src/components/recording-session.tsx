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
import { t } from "@/i18n";
import {
  canUseDisk,
  copyExportedVideo,
  durationFromCount,
  pickExportDestination,
  readActive,
  readCommandResult,
  readPendingRecording,
  readQuality,
  requestCommand,
  setQuality as writeQuality,
  setRecording as writeRecording,
} from "@/record-store";
import type { RecordQuality } from "@/record-store";

interface RecordingSessionState {
  duration: string;
  quality: RecordQuality;
  ready: boolean;
  recording: boolean;
  size: string;
}

interface RecordingSessionActions {
  clearRecord: () => void;
  exportRecord: () => void;
  setQuality: (quality: RecordQuality) => void;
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
  const [quality, setQuality] = useState<RecordQuality>("medium");
  const [ready, setReady] = useState(() => !canUseDisk());
  const intendedRecording = useRef<boolean | null>(null);
  const intendedQuality = useRef<RecordQuality | null>(null);
  const lastActiveId = useRef<string | null>(null);
  const clearing = useRef(false);
  const clearStarted = useRef(0);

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
      const storedQuality = await readQuality();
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
      if (
        intendedQuality.current !== null &&
        storedQuality === intendedQuality.current
      ) {
        intendedQuality.current = null;
      }
      if (cancelled) {
        return;
      }
      setQuality(intendedQuality.current ?? storedQuality);
      const pendingRecording = pendingMatches
        ? pending.recording
        : intendedRecording.current;
      if (clearing.current) {
        const cleared = active.count === 0 && active.sizeBytes === 0;
        const timedOut = Date.now() - clearStarted.current > 5000;
        if (cleared || timedOut) {
          clearing.current = false;
        } else {
          applyActive({ ...active, count: 0, sizeBytes: 0 }, pendingRecording);
          setReady(true);
          return;
        }
      }
      applyActive(active, pendingRecording);
      setReady(true);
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

  const updateQuality = useCallback((next: RecordQuality) => {
    intendedQuality.current = next;
    setQuality(next);
    if (!canUseDisk()) {
      return;
    }
    void writeQuality(next);
  }, []);

  const updateRecording = useCallback((next: boolean) => {
    intendedRecording.current = next;
    setRecording(next);
    if (!canUseDisk()) {
      return;
    }
    void writeRecording(next);
  }, []);

  const clearRecord = useCallback(() => {
    clearing.current = true;
    clearStarted.current = Date.now();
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
    const exportAndSave = async () => {
      const active = await readActive();
      if (!active.id || active.count === 0) {
        return;
      }
      const destination = await pickExportDestination();
      if (!destination) {
        return;
      }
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
          await copyExportedVideo(result.exportPath, destination);
        }
      };
      window.setTimeout(() => {
        void check();
      }, 400);
    };
    void exportAndSave();
  }, []);

  const value = useMemo(
    () => ({
      state: {
        duration: formatClock(durationMs),
        quality,
        ready,
        recording,
        size: formatSize(sizeBytes),
      },
      actions: {
        clearRecord,
        exportRecord,
        setQuality: updateQuality,
        setRecording: updateRecording,
      },
    }),
    [
      clearRecord,
      durationMs,
      exportRecord,
      quality,
      ready,
      recording,
      sizeBytes,
      updateQuality,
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
        {t("recording")}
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

const RecordingMetricValue = function RecordingMetricValue({
  value,
}: {
  value: string;
}) {
  const {
    state: { ready },
  } = useRecordingSession();

  if (!ready) {
    return (
      <span
        aria-busy="true"
        aria-live="polite"
        className="text-muted-foreground text-xs leading-4"
      >
        {t("loading")}
      </span>
    );
  }

  return (
    <span className="text-muted-foreground text-xs leading-4 tabular-nums">
      {value}
    </span>
  );
};

const RecordingTimes = function RecordingTimes() {
  const {
    state: { duration },
  } = useRecordingSession();

  return (
    <Field orientation="horizontal">
      <FieldTitle className="flex-auto">{t("duration")}</FieldTitle>
      <RecordingMetricValue value={duration} />
    </Field>
  );
};

const RecordingSize = function RecordingSize() {
  const {
    state: { size },
  } = useRecordingSession();

  return (
    <Field orientation="horizontal">
      <FieldTitle className="flex-auto">{t("size")}</FieldTitle>
      <RecordingMetricValue value={size} />
    </Field>
  );
};

const RecordingQualityOption = function RecordingQualityOption({
  label,
  value,
}: {
  label: string;
  value: RecordQuality;
}) {
  const {
    state: { quality },
    actions: { setQuality },
  } = useRecordingSession();
  const selected = quality === value;

  return (
    <Button
      type="button"
      size="lg"
      variant={selected ? "default" : "secondary"}
      className="min-w-0 flex-1"
      aria-pressed={selected}
      onClick={() => setQuality(value)}
    >
      {label}
    </Button>
  );
};

const RecordingQuality = function RecordingQuality() {
  return (
    <Field orientation="vertical">
      <FieldTitle>{t("quality")}</FieldTitle>
      <div className="quality-options mt-1 flex w-full">
        <RecordingQualityOption label={t("low")} value="low" />
        <RecordingQualityOption label={t("medium")} value="medium" />
        <RecordingQualityOption label={t("high")} value="high" />
      </div>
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
      {t("deleteRecord")}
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
        {t("confirm")}
      </Button>
      <Button
        type="button"
        size="lg"
        variant="secondary"
        className="min-w-0 flex-1"
        onClick={onCancel}
      >
        {t("cancel")}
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
      {t("exportVideo")}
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
  Quality: RecordingQuality,
  Clear: RecordingClear,
  Export: RecordingExport,
};
