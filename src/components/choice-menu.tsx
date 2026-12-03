"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Disclosure } from "@/components/disclosure";
import { cx } from "@/lib/format";

export type MenuOption = { value: string; label: string; disabled?: boolean };

let openMenuId: string | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setOpenMenu(id: string | null) {
  openMenuId = id;
  listeners.forEach((listener) => listener());
}

function useOpenMenu() {
  return useSyncExternalStore(subscribe, () => openMenuId, () => null);
}

function useMenuSlot() {
  const id = useId();
  const openId = useOpenMenu();
  const open = openId === id;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !rootRef.current?.contains(target)) setOpenMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return {
    id,
    open,
    rootRef,
    triggerRef,
    toggle: () => setOpenMenu(open ? null : id),
    close: () => setOpenMenu(null),
  };
}

function MenuFrame({
  slot,
  label,
  summary,
  className,
  children,
}: {
  slot: ReturnType<typeof useMenuSlot>;
  label: string;
  summary: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div ref={slot.rootRef} className={cx("relative min-w-40 text-sm font-semibold", className)} data-dropdown={label}>
      <span id={`${slot.id}-label`}>{label}</span>
      <button
        ref={slot.triggerRef}
        type="button"
        className="mt-1 flex min-h-11 w-full items-center justify-between rounded-2xl border border-line bg-white px-3 text-left font-normal"
        aria-expanded={slot.open}
        aria-haspopup="listbox"
        aria-controls={`${slot.id}-panel`}
        aria-labelledby={`${slot.id}-label`}
        onClick={slot.toggle}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !slot.open) {
            event.preventDefault();
            setOpenMenu(slot.id);
          }
        }}
      >
        <Disclosure open={slot.open} className="min-w-0 flex-1">
          <span className="truncate">{summary}</span>
        </Disclosure>
      </button>
      {slot.open ? (
        <div
          id={`${slot.id}-panel`}
          role="listbox"
          aria-labelledby={`${slot.id}-label`}
          data-dropdown-panel={label}
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-2xl border border-line bg-card p-3 shadow-lg"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuPanel({
  label,
  summary,
  children,
  className,
}: {
  label: string;
  summary: string;
  children: ReactNode;
  className?: string;
}) {
  const slot = useMenuSlot();
  return (
    <MenuFrame slot={slot} label={label} summary={summary} className={className}>
      {children}
    </MenuFrame>
  );
}

function optionText(label: string) {
  return label.trim() ? label : "—";
}

export function ChoiceMenu({
  label,
  options,
  value,
  defaultValue = "",
  onChange,
  name,
  form,
  required = false,
  disabled = false,
  className,
  multiple = false,
  values,
  defaultValues = [],
  onValuesChange,
  summary,
}: {
  label: string;
  options: MenuOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  multiple?: boolean;
  values?: string[];
  defaultValues?: string[];
  onValuesChange?: (values: string[]) => void;
  summary?: string;
}) {
  const slot = useMenuSlot();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const [uncontrolledMany, setUncontrolledMany] = useState(defaultValues);
  const selected = value !== undefined ? value : uncontrolled;
  const selectedMany = values !== undefined ? values : uncontrolledMany;
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!slot.open || multiple) return;
    const index = Math.max(0, options.findIndex((option) => option.value === selected && !option.disabled));
    const handle = window.requestAnimationFrame(() => optionRefs.current[index]?.focus());
    return () => window.cancelAnimationFrame(handle);
  }, [slot.open, multiple, options, selected]);

  function choose(next: string) {
    if (value === undefined) setUncontrolled(next);
    onChange?.(next);
    setOpenMenu(null);
  }

  function commitMany(next: string[]) {
    if (values === undefined) setUncontrolledMany(next);
    onValuesChange?.(next);
  }

  const enabled = options.filter((option) => !option.disabled);
  const allOn = enabled.length > 0 && enabled.every((option) => selectedMany.includes(option.value));
  const currentLabel = options.find((option) => option.value === selected)?.label;
  const shown =
    summary ??
    (multiple
      ? selectedMany.length === 0
        ? "—"
        : allOn
          ? "All"
          : selectedMany.map((item) => options.find((option) => option.value === item)?.label ?? item).join(", ")
      : optionText(currentLabel ?? ""));

  function move(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : event.key === "ArrowDown" ? Math.min(options.length - 1, index + 1) : Math.max(0, index - 1);
    optionRefs.current[next]?.focus();
  }

  return (
    <div className={cx("relative", className)}>
      {name && !multiple ? (
        <input
          className="pointer-events-none absolute h-px w-px opacity-0"
          name={name}
          value={selected}
          form={form}
          required={required}
          tabIndex={-1}
          aria-hidden
          onChange={() => undefined}
        />
      ) : null}
      {name && multiple
        ? selectedMany.map((item) => <input key={item} type="hidden" name={name} value={item} form={form} />)
        : null}
    <MenuFrame slot={slot} label={label} summary={shown}>
      {multiple ? (
        <div className="mb-2 flex gap-2">
          <button className="min-h-10 rounded-full border border-line px-3 text-sm font-semibold" type="button" onClick={() => commitMany(allOn ? [] : enabled.map((option) => option.value))}>
            Select All
          </button>
          <button className="min-h-10 rounded-full border border-line px-3 text-sm font-semibold" type="button" onClick={() => commitMany([])}>
            Clear All
          </button>
        </div>
      ) : null}
      {options.map((option, index) =>
        multiple ? (
          <label key={`${option.value}-${index}`} className="flex min-h-10 items-center gap-2 text-sm font-normal">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brick"
              checked={selectedMany.includes(option.value)}
              disabled={disabled || option.disabled}
              onChange={() => {
                const next = selectedMany.includes(option.value)
                  ? selectedMany.filter((item) => item !== option.value)
                  : [...selectedMany, option.value];
                commitMany(next);
              }}
            />
            {optionText(option.label)}
          </label>
        ) : (
          <button
            key={`${option.value}-${index}`}
            ref={(node) => {
              optionRefs.current[index] = node;
            }}
            type="button"
            role="option"
            aria-selected={option.value === selected}
            disabled={disabled || option.disabled}
            className={cx("flex min-h-10 w-full items-center rounded-xl px-2 text-left text-sm font-normal", option.value === selected ? "bg-bark text-white" : "hover:bg-paper")}
            onClick={() => choose(option.value)}
            onKeyDown={(event) => move(event, index)}
          >
            {optionText(option.label)}
          </button>
        ),
      )}
    </MenuFrame>
    </div>
  );
}
