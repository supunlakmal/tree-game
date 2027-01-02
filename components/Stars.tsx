/** Up to three stars, the missing ones hollow. */
export function Stars({ count }: { count: number }) {
  return (
    <span className="stars" role="img" aria-label={count + " of 3 stars"}>
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 24 24" className={n <= count ? "lit" : ""}>
          <path d="m12 2 3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z" />
        </svg>
      ))}
    </span>
  );
}
