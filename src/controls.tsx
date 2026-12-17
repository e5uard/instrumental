import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
export function Section({
  number,
  title,
  sub,
  open = true,
  children,
}: {
  number: string;
  title: string;
  sub?: string;
  open?: boolean;
  children: ReactNode;
}) {
  const [show, set] = useState(open);
  return (
    <section>
      <button
        className="section-head"
        aria-expanded={show}
        onClick={() => set(!show)}
      >
        <small>{number}</small>
        {title}
        <span>{sub}</span>
        {show ? <ChevronDown /> : <ChevronRight />}
      </button>
      {show && <div className="fields">{children}</div>}
    </section>
  );
}
export function Choice({
  options,
  value,
  onChange,
  label,
}: {
  options: string[];
  value: number;
  onChange: (i: number) => void;
  label?: string;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((s, i) => (
        <button key={s} aria-pressed={i === value} onClick={() => onChange(i)}>
          {s}
        </button>
      ))}
    </div>
  );
}
export function Select({
  options,
  value,
  onChange,
  label,
}: {
  options: string[];
  value: number;
  onChange: (i: number) => void;
  label: string;
}) {
  return (
    <div className="select">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      >
        {options.map((s, i) => (
          <option key={i} value={i}>
            {s}
          </option>
        ))}
      </select>
      <ChevronDown />
    </div>
  );
}
export function Toggle({
  label,
  value,
  onChange,
  right = false,
}: {
  label: string;
  value: boolean;
  onChange: () => void;
  right?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={value}
      className={"toggle " + (right ? "right" : "")}
      onClick={onChange}
    >
      <i />
      {label}
    </button>
  );
}
export function Slide({
  label,
  min,
  max,
  value,
  unit = "",
  step = 1,
  onChange,
  thin = false,
  signed = false,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  unit?: string;
  step?: number;
  onChange: (n: number) => void;
  thin?: boolean;
  signed?: boolean;
}) {
  const fill = ((value - min) / (max - min)) * 100 + "%";
  return (
    <label className={thin ? "thin" : "slide"}>
      <span>{label}</span>
      <output>
        {signed && value > 0 ? "+" : ""}
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
        {unit}
      </output>
      <i style={{ width: fill }} />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
export function Color({
  label,
  value,
  onChange,
  small = false,
}: {
  label: string;
  value: string;
  onChange: (n: string) => void;
  small?: boolean;
}) {
  return (
    <label className={small ? "dot" : "color"} title={label}>
      {!small && (
        <>
          {label}
          <span>{value.toUpperCase()}</span>
        </>
      )}
      <i style={{ background: value }} />
      <input
        aria-label={label}
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Swatch({
  label,
  active,
  children,
  onClick,
}: {
  label: string;
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="swatch" aria-pressed={active} onClick={onClick}>
      <i>{children}</i>
      {label}
    </button>
  );
}
