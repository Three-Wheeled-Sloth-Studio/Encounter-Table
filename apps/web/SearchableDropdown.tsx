import { useMemo, useState } from "react";
import { Popover } from "@tws-ui/core/react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
  meta?: string;
}

interface SearchableSelectProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly DropdownOption[];
  autoLabel?: string;
  searchPlaceholder?: string;
}

export function SearchableSelect({
  label,
  value,
  onValueChange,
  options,
  autoLabel = "Auto (Weighted)",
  searchPlaceholder = "Search…",
}: SearchableSelectProps) {
  const [query, setQuery] = useState("");

  const selectedLabel = useMemo(() => {
    if (!value || value === "auto") return autoLabel;
    return options.find((o) => o.value === value)?.label ?? value;
  }, [autoLabel, options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.meta && o.meta.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const selectAndClose = (nextVal: string) => {
    onValueChange(nextVal);
    setQuery("");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  };

  return (
    <Popover
      align="start"
      side="bottom"
      trigger={
        <button type="button" className="searchable-trigger" aria-label={label}>
          <span className="searchable-trigger-text">{selectedLabel}</span>
          <ChevronDown size={14} className="searchable-chevron" aria-hidden="true" />
        </button>
      }
    >
      <div className="searchable-popover" role="listbox" aria-label={label}>
        <div className="searchable-search-wrap">
          <Search size={13} className="searchable-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="searchable-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
          />
          {query && (
            <button
              type="button"
              className="searchable-clear-btn"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="searchable-list">
          {!query.trim() && (
            <button
              type="button"
              role="option"
              aria-selected={!value || value === "auto"}
              className={`searchable-option ${!value || value === "auto" ? "searchable-option-selected" : ""}`}
              onClick={() => selectAndClose("auto")}
            >
              <span className="searchable-option-label">{autoLabel}</span>
              {(!value || value === "auto") && <Check size={13} className="searchable-check" />}
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="searchable-empty">No matches</div>
          ) : (
            filtered.map((opt) => {
              const isSelected = value === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`searchable-option ${isSelected ? "searchable-option-selected" : ""}`}
                  onClick={() => selectAndClose(opt.value)}
                >
                  <span className="searchable-option-main">
                    <span className="searchable-option-label">{opt.label}</span>
                    {opt.meta && <span className="searchable-option-meta">{opt.meta}</span>}
                  </span>
                  {isSelected && <Check size={13} className="searchable-check" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </Popover>
  );
}

interface SearchableMultiSelectProps {
  label: string;
  values: readonly string[];
  onValuesChange: (values: string[]) => void;
  options: readonly DropdownOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  allowCustom?: boolean;
}

export function SearchableMultiSelect({
  label,
  values,
  onValuesChange,
  options,
  placeholder = "Any / Auto",
  searchPlaceholder = "Search…",
  allowCustom = false,
}: SearchableMultiSelectProps) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(values), [values]);

  const allOptions = useMemo(() => {
    const known = new Set(options.map((o) => o.value));
    const extras: DropdownOption[] = values
      .filter((v) => !known.has(v))
      .map((v) => ({ value: v, label: v }));
    return [...extras, ...options];
  }, [options, values]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.meta && o.meta.toLowerCase().includes(q)),
    );
  }, [allOptions, query]);

  const triggerText = useMemo(() => {
    if (values.length === 0) return placeholder;
    const labels = values.map(
      (v) => allOptions.find((o) => o.value === v)?.label ?? v,
    );
    if (labels.length <= 2) return labels.join(", ");
    return `${labels[0]}, ${labels[1]} +${labels.length - 2}`;
  }, [allOptions, placeholder, values]);

  const toggle = (val: string) => {
    if (selectedSet.has(val)) {
      onValuesChange(values.filter((v) => v !== val));
    } else {
      onValuesChange([...values, val]);
    }
  };

  const trimmedQuery = query.trim();
  const canAddCustom =
    allowCustom &&
    trimmedQuery.length > 0 &&
    !allOptions.some(
      (o) =>
        o.value.toLowerCase() === trimmedQuery.toLowerCase() ||
        o.label.toLowerCase() === trimmedQuery.toLowerCase(),
    );

  const addCustom = () => {
    if (!canAddCustom) return;
    onValuesChange([...values, trimmedQuery]);
    setQuery("");
  };

  return (
    <Popover
      align="start"
      side="bottom"
      trigger={
        <button type="button" className="searchable-trigger" aria-label={label}>
          <span className="searchable-trigger-text">{triggerText}</span>
          {values.length > 0 && <span className="searchable-count">{values.length}</span>}
          <ChevronDown size={14} className="searchable-chevron" aria-hidden="true" />
        </button>
      }
    >
      <div className="searchable-popover" role="listbox" aria-multiselectable="true" aria-label={label}>
        <div className="searchable-search-wrap">
          <Search size={13} className="searchable-search-icon" aria-hidden="true" />
          <input
            type="text"
            className="searchable-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canAddCustom) {
                e.preventDefault();
                addCustom();
              }
            }}
            placeholder={searchPlaceholder}
            autoFocus
          />
          {query && (
            <button
              type="button"
              className="searchable-clear-btn"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {values.length > 0 && (
          <div className="searchable-chips">
            {values.map((val) => {
              const chipLabel = allOptions.find((o) => o.value === val)?.label ?? val;
              return (
                <button
                  key={val}
                  type="button"
                  className="searchable-chip"
                  title={`Remove ${chipLabel}`}
                  onClick={() => toggle(val)}
                >
                  <span>{chipLabel}</span>
                  <X size={11} aria-hidden="true" />
                </button>
              );
            })}
            <button
              type="button"
              className="searchable-clear-all"
              onClick={() => onValuesChange([])}
            >
              Clear
            </button>
          </div>
        )}

        <div className="searchable-list">
          {canAddCustom && (
            <button
              type="button"
              className="searchable-option searchable-option-add"
              onClick={addCustom}
            >
              <span className="searchable-option-main">
                <Plus size={13} aria-hidden="true" />
                <span className="searchable-option-label">Add &ldquo;{trimmedQuery}&rdquo;</span>
              </span>
            </button>
          )}

          {filtered.length === 0 && !canAddCustom ? (
            <div className="searchable-empty">No matches</div>
          ) : (
            filtered.map((opt) => {
              const isSelected = selectedSet.has(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`searchable-option ${isSelected ? "searchable-option-selected" : ""}`}
                  onClick={() => toggle(opt.value)}
                >
                  <span className="searchable-option-main">
                    <span className={`searchable-box ${isSelected ? "searchable-box-checked" : ""}`}>
                      {isSelected && <Check size={11} />}
                    </span>
                    <span className="searchable-option-label">{opt.label}</span>
                    {opt.meta && <span className="searchable-option-meta">{opt.meta}</span>}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Popover>
  );
}
