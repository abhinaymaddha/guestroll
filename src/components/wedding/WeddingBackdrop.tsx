/** Fork addition: ivory, a faint lattice and pink/peach washes, fixed behind the page so the glass has something to blur. */
export function WeddingBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="wedding-lattice absolute inset-0" />
      <div className="wedding-wash -top-16 -left-32 size-80 bg-[#f6b8cb] opacity-75" />
      <div className="wedding-wash top-36 -right-32 size-72 bg-[#ffd3b8] opacity-80" />
      <div className="wedding-wash -bottom-10 -left-20 size-80 bg-[#f9c6d6] opacity-60" />
    </div>
  );
}
