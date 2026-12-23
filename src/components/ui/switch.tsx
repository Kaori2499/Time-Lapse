import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";
import { useState } from "react";

const SWITCH_SIZES = {
  default: { width: 28, height: 16, thumb: 12, pad: 2 },
  sm: { width: 24, height: 16, thumb: 12, pad: 2 },
} as const;

const Switch = function Switch({
  className,
  size = "default",
  checked,
  defaultChecked,
  onCheckedChange,
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default";
}) {
  const metrics = SWITCH_SIZES[size];
  const [uncontrolledChecked, setUncontrolledChecked] = useState(
    Boolean(defaultChecked)
  );
  const isChecked = checked ?? uncontrolledChecked;
  const thumbX = isChecked
    ? metrics.width - metrics.pad - metrics.thumb
    : metrics.pad;
  const radius = metrics.height / 2;
  const thumbRadius = metrics.thumb / 2;

  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(nextChecked, eventDetails) => {
        if (checked === undefined) {
          setUncontrolledChecked(nextChecked);
        }
        onCheckedChange?.(nextChecked, eventDetails);
      }}
      className={cn(
        "peer group/switch focus-visible:ring-ring/30 relative flex shrink-0 cursor-pointer items-center border-0 bg-transparent p-0 outline-none focus-visible:ring-2 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-[size=default]:h-[16px] data-[size=default]:w-[28px] data-[size=sm]:h-[16px] data-[size=sm]:w-[24px]",
        className
      )}
      {...props}
    >
      <svg
        aria-hidden="true"
        width={metrics.width}
        height={metrics.height}
        viewBox={`0 0 ${metrics.width} ${metrics.height}`}
        className="block"
      >
        <rect
          width={metrics.width}
          height={metrics.height}
          rx={radius}
          ry={radius}
          className={isChecked ? "fill-primary" : "fill-input"}
        />
        <circle
          cx={thumbX + thumbRadius}
          cy={metrics.pad + thumbRadius}
          r={thumbRadius}
          className={
            isChecked
              ? "fill-primary-foreground"
              : "fill-background dark:fill-foreground"
          }
        />
      </svg>
      <SwitchPrimitive.Thumb data-slot="switch-thumb" className="hidden" />
    </SwitchPrimitive.Root>
  );
};

export { Switch };
