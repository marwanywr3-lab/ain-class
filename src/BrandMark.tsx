import bulbulHead from "./bulbul-head.png";

// بلبل head on the right (RTL start), the word "class" on its left.
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span className={`brand-mark ${className}`.trim()} role="img" aria-label="بلبل class">
      <img src={bulbulHead} alt="" />
      <strong>class</strong>
    </span>
  );
}
