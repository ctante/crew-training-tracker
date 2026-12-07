"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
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
  return {
    id,
    open,
    toggle: () => setOpenMenu(open ? null : id),
    close: () => setOpenMenu(null),
    claim: () => setOpenMenu(id),
  };
}

function MenuFrame({
  slot,
  label,
  summary,
  className,
  children,
  trigger,
}: {
  slot: ReturnType<typeof useMenuSlot>;
  label: string;
  summary: string;
  className?: string;
  children: ReactNode;
  trigger?: (bind: { ref: RefObject<HTMLElement | null> }) => ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!slot.open) return;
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
  }, [slot.open]);
  return (
    <div ref={rootRef} className={cx("relative min-w-40 text-sm font-semibold", className)} data-dropdown={label}>
      <span id={`${slot.id}-label`}>{label}</span>
      {/* The combobox input attaches this ref. Nothing reads it while rendering. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {trigger ? trigger({ ref: triggerRef }) : (
      <button
        ref={(node) => {
          triggerRef.current = node;
        }}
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
      )}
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

export type ComboOption = { value: string; label: string; hint?: string; group?: string };

export function foldComboText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function comboNameMatches(name: string, query: string) {
  const needle = foldComboText(query).trim();
  if (!needle) return true;
  const hay = foldComboText(name);
  if (hay.includes(needle)) return true;
  const words = hay.split(/\s+/).filter(Boolean);
  let start = 0;
  for (const part of needle.split(/\s+/).filter(Boolean)) {
    const found = words.slice(start).findIndex((word) => word.startsWith(part));
    if (found < 0) return false;
    start += found + 1;
  }
  return true;
}

export function filterComboOptions<T extends { value: string; label: string }>(options: T[], query: string, limit = 50) {
  const needle = foldComboText(query).trim();
  const matched = needle ? options.filter((option) => option.value !== "" && comboNameMatches(option.label, needle)) : options;
  return matched.slice(0, limit);
}

export function ComboMenu({
  label,
  name,
  options,
  value,
  defaultValue = "",
  onChange,
  placeholder,
  required = false,
  disabled = false,
  emptyLabel = "—",
  noMatchText = "No Matching Names",
  form,
  className,
}: {
  label: string;
  name?: string;
  options: ComboOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  emptyLabel?: string;
  noMatchText?: string;
  form?: string;
  className?: string;
}) {
  const slot = useMenuSlot();
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const selected = value !== undefined ? value : uncontrolled;
  const picked = selected ? options.find((option) => option.value === selected) : undefined;
  const committedLabel = picked?.label ?? "";
  const [draft, setDraft] = useState(committedLabel);
  const [trackedLabel, setTrackedLabel] = useState(committedLabel);
  const [unresolved, setUnresolved] = useState(false);
  const [active, setActive] = useState(0);
  const [activeQuery, setActiveQuery] = useState(draft);
  if (committedLabel !== trackedLabel) {
    setTrackedLabel(committedLabel);
    setDraft(committedLabel);
    setUnresolved(false);
  }
  if (draft !== activeQuery) {
    setActiveQuery(draft);
    setActive(0);
  }
  const browsing = foldComboText(draft).trim() === foldComboText(committedLabel).trim();
  const matches = filterComboOptions(options, browsing ? "" : draft);
  const activeOption = matches[Math.min(active, Math.max(matches.length - 1, 0))];
  const activeIndex = activeOption ? matches.indexOf(activeOption) : -1;
  const activeId = activeIndex >= 0 ? `${slot.id}-opt-${activeIndex}` : undefined;

  function commit(option: ComboOption) {
    const label = option.value ? option.label : "";
    setUnresolved(false);
    setDraft(label);
    if (value === undefined) setUncontrolled(option.value);
    onChange?.(option.value);
    setOpenMenu(null);
  }

  function clear() {
    setUnresolved(false);
    setDraft("");
    if (value === undefined) setUncontrolled("");
    onChange?.("");
    setOpenMenu(null);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!slot.open) {
        setOpenMenu(slot.id);
        setActive(0);
        return;
      }
      setActive((current) => {
        if (matches.length === 0) return 0;
        const next = event.key === "ArrowDown" ? current + 1 : current - 1;
        return Math.max(0, Math.min(matches.length - 1, next));
      });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (slot.open && matches[active]) commit(matches[active]);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpenMenu(null);
      return;
    }
    if (event.key === "Tab") setOpenMenu(null);
  }

  return (
    <MenuFrame
      slot={slot}
      label={label}
      summary={committedLabel || emptyLabel}
      className={className}
      trigger={({ ref }) => (
        <div className="mt-1 flex min-h-11 items-center rounded-2xl border border-line bg-white pr-1" data-mismatch={unresolved ? "true" : "false"}>
          {name ? (
            <input className="pointer-events-none absolute h-px w-px opacity-0" name={name} value={selected} form={form} required={required} tabIndex={-1} aria-hidden onChange={() => undefined} />
          ) : null}
          <input
            ref={ref as RefObject<HTMLInputElement | null>}
            role="combobox"
            aria-expanded={slot.open}
            aria-haspopup="listbox"
            aria-controls={`${slot.id}-panel`}
            aria-autocomplete="list"
            aria-activedescendant={slot.open ? activeId : undefined}
            aria-labelledby={`${slot.id}-label`}
            className="min-w-0 flex-1 bg-transparent px-3 py-2 font-normal outline-none disabled:text-ink/40"
            value={draft}
            placeholder={placeholder || emptyLabel}
            disabled={disabled}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              const next = event.target.value;
              setDraft(next);
              if (next.trim() === "") {
                setUnresolved(false);
                if (value === undefined) setUncontrolled("");
                onChange?.("");
              } else {
                setUnresolved(foldComboText(next).trim() !== foldComboText(committedLabel).trim());
              }
              if (!disabled) setOpenMenu(slot.id);
            }}
            onKeyDown={onKeyDown}
          />
          <button className="min-h-9 min-w-9 rounded-full px-2 text-base font-semibold text-ink/60" type="button" aria-label="Clear" disabled={disabled} onClick={clear}>
            ×
          </button>
          <button className="min-h-9 rounded-full px-2" type="button" aria-label={`Show ${label}`} disabled={disabled} onClick={slot.toggle}>
            <Disclosure open={slot.open}>{""}</Disclosure>
          </button>
        </div>
      )}
    >
      {matches.length === 0 ? (
        <p className="px-2 py-2 text-sm font-normal text-ink/60">{noMatchText}</p>
      ) : (
        matches.map((option, index) => {
          const previous = matches[index - 1];
          return (
            <div key={`${option.value}-${index}`}>
              {option.group && option.group !== previous?.group ? (
                <p className="px-2 pt-2 text-xs font-bold uppercase tracking-wide text-ink/45">{option.group}</p>
              ) : null}
              <button
                id={`${slot.id}-opt-${index}`}
                type="button"
                role="option"
                aria-selected={index === active}
                className={cx(
                  "flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-sm font-normal",
                  index === active ? "bg-bark text-white" : "hover:bg-paper",
                )}
                onMouseEnter={() => setActive(index)}
                onClick={() => commit(option)}
              >
                <span>{option.label || emptyLabel}</span>
                {option.hint ? <span className={cx("text-xs", index === active ? "text-white/80" : "text-ink/50")}>{option.hint}</span> : null}
              </button>
            </div>
          );
        })
      )}
    </MenuFrame>
  );
}
