"use client";

import { createController, css, definePrimitive, dispatch } from "@ui-sdk/core";
import {
  createParts,
  mergeProps,
  renderElement,
  usePart,
  usePrimitive,
} from "@ui-sdk/react/primitive";
import type { PartProps, RenderProp } from "@ui-sdk/react/primitive";
import type React from "react";

import { cn } from "@/lib/utils";

/*
 * A stopwatch or a countdown. UI SDK has no timer, so this one is a
 * primitive of its own: it measures the time that really passed, so a clock
 * in a tab someone left comes back right; its area is a `timer` region read
 * as a whole; its action parts are buttons that hide when they can't act,
 * and a controller drives it from anywhere. A style draws the digits, their
 * labels and the separators through the hooks; the layout holds in every
 * style.
 */

type TimerUnit = "days" | "hours" | "minutes" | "seconds" | "milliseconds";

type TimerAction = "start" | "pause" | "resume" | "reset" | "restart";

export interface TimerTime<T = number> {
  days: T;
  hours: T;
  milliseconds: T;
  minutes: T;
  seconds: T;
}

/** Whether the clock is stopped, running or paused. */
export type TimerStatus = "idle" | "running" | "paused";

/** What `onTick` and `onComplete` receive after the time, in milliseconds. */
export interface TimerTickDetails {
  /** The time, two digits a unit (three for milliseconds). */
  formattedTime: TimerTime<string>;
  /** A tick of the clock. */
  reason: "timeout";
  /** The time, split into days, hours, minutes, seconds and milliseconds. */
  time: TimerTime;
}

/** What `getValueLabel` receives after the time, in milliseconds. */
export interface TimerValueLabelDetails {
  formattedTime: TimerTime<string>;
  time: TimerTime;
}

/** What `render` functions and the root's children receive. */
export interface TimerState {
  formattedTime: TimerTime<string>;
  /** Where the time sits between `startMs` and the target, from 0 to 1. */
  progress: number;
  status: TimerStatus;
  time: TimerTime;
  /** The time, in milliseconds. */
  value: number;
}

/**
 * Drives a timer from outside it, like a keyboard shortcut or a button
 * elsewhere. Create one with `createTimerController()` and pass it as
 * `controller`.
 */
export interface TimerController {
  getStatus: () => TimerStatus;
  /** The time, in milliseconds. */
  getValue: () => number;
  pause: () => void;
  /** Back to `startMs`. A running timer keeps running; a paused one stops. */
  reset: () => void;
  /** Back to `startMs`, and runs. */
  restart: () => void;
  resume: () => void;
  start: () => void;
}

export const createTimerController = () => createController<TimerController>();

interface TimerOptions {
  autoStart?: boolean;
  controller?: TimerController;
  countdown?: boolean;
  getValueLabel?: (value: number, details: TimerValueLabelDetails) => string;
  interval?: number;
  onComplete?: (value: number, details: TimerTickDetails) => void;
  onTick?: (value: number, details: TimerTickDetails) => void;
  startMs?: number;
  targetMs?: number;
}

interface TimerStoreState {
  countdown: boolean;
  /** The time it shows, in milliseconds. */
  currentMs: number;
  startMs: number;
  status: TimerStatus;
  targetMs: number | undefined;
}

const msToTime = (ms: number): TimerTime => {
  const time = Math.max(0, ms);
  return {
    days: Math.floor(time / 86_400_000),
    hours: Math.floor(time / 3_600_000) % 24,
    milliseconds: time % 1000,
    minutes: Math.floor(time / 60_000) % 60,
    seconds: Math.floor(time / 1000) % 60,
  };
};

const formatTime = (time: TimerTime): TimerTime<string> => ({
  days: String(time.days).padStart(2, "0"),
  hours: String(time.hours).padStart(2, "0"),
  milliseconds: String(time.milliseconds).padStart(3, "0"),
  minutes: String(time.minutes).padStart(2, "0"),
  seconds: String(time.seconds).padStart(2, "0"),
});

const defaultValueLabel = (
  _value: number,
  { time, formattedTime }: TimerValueLabelDetails
) =>
  `${time.days} days ${formattedTime.hours}:${formattedTime.minutes}:${formattedTime.seconds}`;

/** Where it stops: `targetMs`, or zero for a countdown without one. */
const targetOf = (state: Pick<TimerStoreState, "countdown" | "targetMs">) =>
  state.targetMs ?? (state.countdown ? 0 : undefined);

const reached = (state: TimerStoreState, ms: number) => {
  const target = targetOf(state);
  if (target === undefined) {
    return false;
  }
  return state.countdown ? ms <= target : ms >= target;
};

const progressOf = (state: TimerStoreState) => {
  const target = state.targetMs ?? 0;
  const [from, to] = state.countdown
    ? [target, state.startMs]
    : [state.startMs, target];
  if (to === from) {
    return 0;
  }
  return Math.min(1, Math.max(0, (state.currentMs - from) / (to - from)));
};

const timerState = (state: TimerStoreState): TimerState => {
  const time = msToTime(state.currentMs);
  return {
    formattedTime: formatTime(time),
    progress: progressOf(state),
    status: state.status,
    time,
    value: state.currentMs,
  };
};

const details = (ms: number) => {
  const time = msToTime(ms);
  return { formattedTime: formatTime(time), reason: "timeout" as const, time };
};

const hiddenWhen: Record<TimerAction, (status: TimerStatus) => boolean> = {
  pause: (status) => status !== "running",
  reset: (status) => status === "idle",
  restart: () => false,
  resume: (status) => status !== "paused",
  start: (status) => status !== "idle",
};

const timerPrimitive = definePrimitive({
  api: (context) => {
    const { store } = context;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Ticks count from a fixed point, so a late timeout doesn't add up to drift.
    let anchor = { at: 0, ms: 0 };
    let bound = false;

    const interval = () => Math.max(1, context.options().interval ?? 1000);

    const halt = () => {
      clearTimeout(timer);
      timer = undefined;
    };

    const tick = function tick() {
      const state = store.get();
      if (state.status !== "running") {
        return;
      }
      const step = interval();
      const elapsed = Math.floor((performance.now() - anchor.at) / step) * step;
      const target = targetOf(state);
      let next = anchor.ms + (state.countdown ? -elapsed : elapsed);
      if (target !== undefined) {
        next = state.countdown
          ? Math.max(next, target)
          : Math.min(next, target);
      }
      if (next !== state.currentMs) {
        store.set({ currentMs: next });
        dispatch(context, "onTick", next, details(next));
      }
      if (reached(store.get(), next)) {
        halt();
        store.set({ status: "idle" });
        dispatch(context, "onComplete", next, details(next));
        return;
      }
      schedule();
    };

    const schedule = () => {
      halt();
      const step = interval();
      const elapsed = performance.now() - anchor.at;
      timer = setTimeout(tick, step - (elapsed % step));
    };

    const run = () => {
      anchor = { at: performance.now(), ms: store.get().currentMs };
      if (bound) {
        schedule();
      }
    };

    const toStart = () => store.set({ currentMs: store.get().startMs });

    let startMs = context.options().startMs ?? 0;
    context.onOptions((options) => {
      const next = options.startMs ?? 0;
      if (next === startMs) {
        return;
      }
      startMs = next;
      store.set({ startMs: next });
      api.restart();
    });
    context.onDestroy(halt);

    const api = {
      getStatus: () => store.get().status,
      getValue: () => store.get().currentMs,
      internal: {
        act(action: TimerAction) {
          api[action]();
        },
        /** Starts ticking while the timer is on the page. */
        connect() {
          bound = true;
          if (store.get().status === "running") {
            run();
          }
          return () => {
            bound = false;
            halt();
          };
        },
        label(ms: number) {
          const time = msToTime(ms);
          return (context.options().getValueLabel ?? defaultValueLabel)(ms, {
            formattedTime: formatTime(time),
            time,
          });
        },
        play() {
          if (store.get().status === "paused") {
            api.resume();
          } else {
            api.start();
          }
        },
      },
      pause() {
        if (store.get().status !== "running") {
          return;
        }
        halt();
        store.set({ status: "paused" });
      },
      reset() {
        const { status } = store.get();
        toStart();
        if (status === "running") {
          run();
        } else {
          store.set({ status: "idle" });
        }
      },
      restart() {
        toStart();
        store.set({ status: "running" });
        run();
      },
      resume() {
        if (store.get().status !== "paused") {
          return;
        }
        store.set({ status: "running" });
        run();
      },
      start() {
        if (store.get().status !== "idle") {
          return;
        }
        store.set({ status: "running" });
        run();
      },
    };
    return api;
  },
  name: "timer",
  options: {
    autoStart: "boolean",
    controller: "value",
    countdown: "boolean",
    getValueLabel: "value",
    interval: "number",
    onComplete: "callback",
    onTick: "callback",
    startMs: "number",
    targetMs: "number",
  },
  slots: (slot) => {
    // `hidden` passed in wins over the state, like `hidden={false}` on a Reset that always shows.
    const hidden = (name: TimerAction, status: TimerStatus, given?: boolean) =>
      (given ?? hiddenWhen[name](status)) ? "" : undefined;
    const action = (name: TimerAction) =>
      slot<{ hidden?: boolean }, TimerState>({
        attrs: (state, { props }) => ({
          hidden: hidden(name, state.status, props.hidden),
          type: "button",
        }),
        press: ({ api }) => api.internal.act(name),
        props: { hidden: "boolean", id: "id" },
        state: timerState,
      });

    return {
      "action-trigger": slot<
        { action: TimerAction; hidden?: boolean },
        TimerState
      >({
        attrs: (state, { props }) => ({
          hidden: hidden(props.action, state.status, props.hidden),
          type: "button",
        }),
        press: ({ api, props }) => api.internal.act(props.action),
        props: { action: "string", hidden: "boolean", id: "id" },
        state: timerState,
      }),
      area: slot<object, TimerState>({
        attrs: (state, { api }) => ({
          "aria-atomic": "true",
          "aria-label": api.internal.label(state.currentMs),
        }),
        role: "timer",
        state: timerState,
      }),
      control: slot<object, TimerState>({ state: timerState }),
      item: slot<{ type: TimerUnit }, TimerState & { text: string }>({
        attrs: (state, { props }) => ({
          "data-type": props.type,
          style: css({
            "--value": String(msToTime(state.currentMs)[props.type]),
          }),
        }),
        props: { id: "id", type: "string" },
        state: (state, { props }) => {
          const shown = timerState(state);
          return { ...shown, text: shown.formattedTime[props.type] };
        },
      }),
      pause: action("pause"),
      play: slot<{ hidden?: boolean }, TimerState>({
        attrs: (state, { props }) => ({
          "aria-label": state.status === "paused" ? "Resume" : "Start",
          hidden: (props.hidden ?? state.status === "running") ? "" : undefined,
          type: "button",
        }),
        press: ({ api }) => api.internal.play(),
        props: { hidden: "boolean", id: "id" },
        state: timerState,
      }),
      reset: action("reset"),
      restart: action("restart"),
      resume: action("resume"),
      root: slot<object, TimerState>({
        attrs: (state) => ({ "data-state": state.status }),
        bind: (_el, part) => part.api.internal.connect(),
        state: timerState,
      }),
      separator: slot({ attrs: () => ({ "aria-hidden": "true" }) }),
      start: action("start"),
    };
  },
  state: (options: TimerOptions): TimerStoreState => ({
    countdown: options.countdown ?? false,
    currentMs: options.startMs ?? 0,
    startMs: options.startMs ?? 0,
    status: options.autoStart ? "running" : "idle",
    targetMs: options.targetMs,
  }),
  sync: (options) => ({
    countdown: options.countdown ?? false,
    targetMs: options.targetMs,
  }),
});

const parts = createParts(timerPrimitive, {
  "action-trigger": "button",
  area: "div",
  control: "div",
  item: "div",
  pause: "button",
  play: "button",
  reset: "button",
  restart: "button",
  resume: "button",
  separator: "div",
  start: "button",
});

/** shadcn/ui's shape: a class string and children, around UI SDK's part props. */
type WithClassName<T, State = TimerState> = Omit<
  T,
  "className" | "children"
> & {
  className?: string;
  children?: React.ReactNode | ((state: State) => React.ReactNode);
};

type DivProps = WithClassName<PartProps<"div", TimerState>>;

/** The milliseconds from now until `date`, for a countdown's `startMs`; 0 once it has passed. */
export const remainingMsUntilDate = (date: Date): number => {
  const end = new Date(date).getTime();

  return Math.max(0, end - Date.now());
};

export interface TimerProps extends DivProps {
  /**
   * Starts running as soon as it's on the page.
   *
   * @default false
   */
  autoStart?: boolean;
  /** Drives it from outside. Create one with `createTimerController()`. */
  controller?: TimerController;
  /**
   * Counts down from `startMs` to `targetMs`, or to zero without one.
   *
   * @default false
   */
  countdown?: boolean;
  /**
   * The area's name, read out with its role of `timer`, from the time in
   * milliseconds and the time split into units.
   *
   * @default "0 days 00:05:00"
   */
  getValueLabel?: (value: number, details: TimerValueLabelDetails) => string;
  /**
   * How often it ticks, in milliseconds. 100 updates the tenths.
   *
   * @default 1000
   */
  interval?: number;
  /** Runs once the time reaches `targetMs`, or zero for a countdown without one. */
  onComplete?: (value: number, details: TimerTickDetails) => void;
  /** Runs on every tick, with the time in milliseconds. */
  onTick?: (value: number, details: TimerTickDetails) => void;
  /**
   * The time it starts from, in milliseconds. Changing it restarts it.
   *
   * @default 0
   */
  startMs?: number;
  /** The time it stops at, in milliseconds: above `startMs` counting up, below it counting down. */
  targetMs?: number;
}

export const Timer = (props: TimerProps) => {
  const {
    autoStart,
    controller,
    countdown,
    getValueLabel,
    startMs,
    targetMs,
    interval,
    onTick,
    onComplete,
    className,
    ...rest
  } = props;
  const handle = usePrimitive(timerPrimitive, {
    autoStart,
    controller,
    countdown,
    getValueLabel,
    interval,
    onComplete,
    onTick,
    startMs,
    targetMs,
  });

  return usePart(
    handle,
    "root",
    {},
    {
      ...rest,
      className: cn(
        "text-foreground flex min-w-0 flex-col items-start gap-4",
        className
      ),
    },
    "div"
  );
};

/** The time, read by screen readers as one `timer` region. */
export const TimerArea = (props: DivProps) => {
  const { className, ...rest } = props;

  return (
    <parts.Area
      className={cn(
        "flex items-center gap-2 has-data-[slot=timer-item-label]:items-start",
        className
      )}
      {...rest}
    />
  );
};

export interface TimerItemGroupProps extends React.ComponentProps<"div"> {
  /**
   * Puts the label under the digits (`vertical`) or beside them (`horizontal`).
   *
   * @default "vertical"
   */
  orientation?: "horizontal" | "vertical";
  /** Renders your own element in place of the `div`. */
  render?: RenderProp<{ orientation: "horizontal" | "vertical" }>;
}

/** A unit's digits with their label. */
export const TimerItemGroup = (props: TimerItemGroupProps) => {
  const { orientation = "vertical", className, render, ...rest } = props;

  return renderElement(
    "div",
    mergeProps(
      { "data-orientation": orientation, "data-slot": "timer-item-group" },
      {
        className: cn(
          "flex items-center data-[orientation=horizontal]:flex-row data-[orientation=vertical]:flex-col",
          className
        ),
      },
      rest
    ),
    render,
    { orientation }
  );
};

/** One unit's digits, like the minutes, two to a unit and three for milliseconds. */
export const TimerItem = (
  props: Omit<
    WithClassName<PartProps<"div", TimerState & { text: string }>>,
    "children"
  > & {
    /** Which part of the time it shows. */
    type: TimerUnit;
  }
) => {
  const { type, className, ...rest } = props;

  return (
    <parts.Item
      className={cn(
        "text-foreground w-fit min-w-[2.5ch] text-center text-3xl font-semibold tracking-wider tabular-nums",
        className
      )}
      type={type}
      {...rest}
    >
      {(state) => state.text}
    </parts.Item>
  );
};

/** A unit's name under or beside its digits, like "minutes". */
export const TimerItemLabel = (
  props: React.ComponentProps<"div"> & {
    /** Renders your own element in place of the `div`. */
    render?: RenderProp;
  }
) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "div",
    mergeProps(
      { "data-slot": "timer-item-label" },
      { className: cn("text-muted-foreground text-xs", className) },
      rest
    ),
    render
  );
};

/** What sits between two units, a colon unless you write another. Hidden from screen readers. */
export const TimerSeparator = (
  props: Omit<PartProps<"div">, "className" | "children"> & {
    className?: string;
    children?: React.ReactNode;
  }
) => {
  const { className, children, ...rest } = props;

  return (
    <parts.Separator
      className={cn("text-muted-foreground text-2xl font-semibold", className)}
      {...rest}
    >
      {children ?? ":"}
    </parts.Separator>
  );
};

/** A row for the timer's buttons. */
export const TimerControl = (props: DivProps) => {
  const { className, ...rest } = props;

  return (
    <parts.Control
      className={cn("flex items-center gap-2", className)}
      {...rest}
    />
  );
};

type ButtonProps = WithClassName<PartProps<"button", TimerState>> & {
  /** Shows it whatever the clock is doing (`false`), or hides it (`true`). */
  hidden?: boolean;
};

/** A button that does `action`, hidden while it can't. */
export const TimerActionTrigger = (
  props: ButtonProps & {
    /** What pressing it does: `start`, `pause`, `resume`, `reset` or `restart`. */
    action: TimerAction;
  }
) => <parts.ActionTrigger {...props} />;

/** Pauses a running timer; hidden while it isn't running. */
export const TimerPause = (props: ButtonProps) => (
  <parts.Pause aria-label="Pause" {...props} />
);

/** Resumes a paused timer; hidden while it isn't paused. */
export const TimerResume = (props: ButtonProps) => (
  <parts.Resume aria-label="Resume" {...props} />
);

/** Starts a stopped timer; hidden once it has started. */
export const TimerStart = (props: ButtonProps) => (
  <parts.Start aria-label="Start" {...props} />
);

/** Puts the time back to `startMs`; hidden while the timer is stopped. */
export const TimerReset = (props: ButtonProps) => (
  <parts.Reset aria-label="Reset" {...props} />
);

/** Puts the time back to `startMs` and runs it. */
export const TimerRestart = (props: ButtonProps) => (
  <parts.Restart aria-label="Restart" {...props} />
);

/** Starts a stopped timer or resumes a paused one, named Start or Resume; hidden while it runs. */
export const TimerPlay = (props: ButtonProps) => <parts.Play {...props} />;
