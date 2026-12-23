import { createContext, use, useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { createTimerController, Timer } from "@/components/ui/timer";
import type { TimerController, TimerStatus } from "@/components/ui/timer";

interface RecordingSessionState {
  canvasTime: string;
  duration: string;
  recording: boolean;
  status: TimerStatus;
}

interface RecordingSessionActions {
  setRecording: (recording: boolean) => void;
}

interface RecordingSessionMeta {
  controller: TimerController;
}

interface RecordingSessionContextValue {
  state: RecordingSessionState;
  actions: RecordingSessionActions;
  meta: RecordingSessionMeta;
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
  const controller = useMemo(() => createTimerController(), []);
  const [status, setStatus] = useState<TimerStatus>("idle");
  const [canvasMs, setCanvasMs] = useState(0);

  const setRecording = useCallback(
    (recording: boolean) => {
      const current = controller.getStatus() ?? status;

      if (recording) {
        if (current === "paused") {
          controller.resume();
        } else if (current === "idle") {
          controller.start();
        }
        setStatus("running");
        return;
      }

      if (current === "running") {
        controller.pause();
        setStatus("paused");
      }
    },
    [controller, status]
  );

  const value = useMemo(
    () => ({
      state: {
        canvasTime: formatClock(canvasMs),
        duration: formatClock(0),
        recording: status === "running",
        status,
      },
      actions: {
        setRecording,
      },
      meta: { controller },
    }),
    [canvasMs, controller, setRecording, status]
  );

  return (
    <RecordingSessionContext value={value}>
      <Timer
        controller={controller}
        className="hidden"
        onTick={(nextMs) => setCanvasMs(nextMs)}
      />
      {children}
    </RecordingSessionContext>
  );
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
        onCheckedChange={setRecording}
      />
    </Field>
  );
};

const RecordingTimes = function RecordingTimes() {
  const {
    state: { canvasTime, duration },
  } = useRecordingSession();

  return (
    <>
      <Field orientation="horizontal">
        <FieldTitle className="flex-auto">Time in Canvas</FieldTitle>
        <span className="text-muted-foreground text-xs/relaxed tabular-nums">
          {canvasTime}
        </span>
      </Field>
      <Field orientation="horizontal">
        <FieldTitle className="flex-auto">Time-lapse Duration:</FieldTitle>
        <span className="text-muted-foreground text-xs/relaxed tabular-nums">
          {duration}
        </span>
      </Field>
    </>
  );
};

const RecordingExport = function RecordingExport() {
  return (
    <Button type="button" size="lg" className="w-full">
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
  Export: RecordingExport,
};
